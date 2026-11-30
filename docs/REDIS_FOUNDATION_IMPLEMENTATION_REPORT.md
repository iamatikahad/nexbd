# Redis Foundation & Distributed Rate Limiting — Implementation Report

**Date:** 2026-11-25 · **Driver:** ioredis 5.11.1 · **Throttler:** @nestjs/throttler 6.7.1
**Mode:** Implemented with `REDIS_ENABLED=false` default — production behavior unchanged until explicitly enabled.

## A. Implementation summary

### Files created
| File | Purpose |
|---|---|
| `apps/backend/src/infrastructure/redis/redis.config.ts` | Env parsing/validation (pure, unit-tested) |
| `apps/backend/src/infrastructure/redis/redis.service.ts` | Connection lifecycle, status, bounded health probe |
| `apps/backend/src/infrastructure/redis/redis-throttler.storage.ts` | `ThrottlerStorage` impl — atomic Lua fixed-window counter + failure policies |
| `apps/backend/src/infrastructure/redis/redis.module.ts` | `@Global()` module |
| `apps/backend/src/infrastructure/redis/redis.config.spec.ts` | 10 config tests |
| `apps/backend/src/infrastructure/redis/redis-throttler.storage.spec.ts` | 7 storage/failure-policy tests |

### Files modified
| File | Change |
|---|---|
| `apps/backend/src/app.module.ts` | `RedisModule` import; `ThrottlerModule.forRoot` → `forRootAsync` injecting `RedisService`; storage = `RedisThrottlerStorage` only when enabled, else `undefined` (default in-memory — identical to before) |
| `apps/backend/src/modules/health/health.controller.ts` | Adds `redis: {status, latencyMs?}` to `/api/health`; Redis outage → `degraded`, never fails health |
| `.env.example` | Documented `REDIS_*` vars (all commented except `REDIS_ENABLED=false`) |
| `apps/backend/package.json` | `+ ioredis@^5.11.1` |

### Architecture decisions
- **Oracle untouched** — Redis holds only ephemeral throttle counters; no business data cached (per spec §9).
- **Single shared client** created at boot, reused process-wide; never per-request.
- **Non-blocking startup** — boot waits at most `connectTimeout+1s` for `ready`, then continues degraded.
- **`req.ip` tracker kept** — ThrottlerGuard runs before JwtAuthGuard so `req.user` is unavailable; unverified JWT claims would be spoofable anyway. Express `req.ip` is the socket address (no trust-proxy configured) — same identity semantics as before, now shared across instances.
- **Keys are sha256 hashes** from `generateKey` — bounded length, no raw IPs/user input; namespaced `nexbd:ratelimit:{throttler}:{hash}` (+`:block`).

## B. Configuration

All env vars (defaults = disabled/safe):

```
REDIS_ENABLED=false          # master switch
REDIS_URL=                   # redis:// or rediss:// (overrides discrete fields it sets)
REDIS_HOST=127.0.0.1  REDIS_PORT=6379  REDIS_DB=0
REDIS_USERNAME=  REDIS_PASSWORD=
REDIS_TLS=false
REDIS_CONNECT_TIMEOUT_MS=5000  REDIS_COMMAND_TIMEOUT_MS=3000
REDIS_MAX_RETRIES=3           # backoff cap multiplier; retry delay capped at 30s
REDIS_KEY_PREFIX=nexbd:
REDIS_HEALTH_CHECK_ENABLED=true
REDIS_THROTTLE_FAILURE=local-fallback   # local-fallback | fail-open | fail-closed
```

Validation rejects bad ports/timeouts/db/retry/policy values **at startup**. `describeRedisConfig` logs host/port/db/tls/auth-presence/prefix — never passwords or credentialed URLs.

**Prod example (no secrets):**
```
REDIS_ENABLED=true
REDIS_URL=rediss://redis-user@redis.internal:6380/0   # password via REDIS_PASSWORD or ACL-managed secret
REDIS_TLS=true
REDIS_THROTTLE_FAILURE=local-fallback
```

## C. Distributed rate limiting

- **Before:** `ThrottlerModule.forRoot([{ttl:60_000, limit:300}])` → in-memory `ThrottlerService`; per-process, reset on restart.
- **After (enabled):** same throttler definitions + `RedisThrottlerStorage` → shared counters across instances.
- **Atomicity:** single `EVAL` Lua script — block-check → `INCR` → conditional `EXPIRE` → conditional block `SET PX`. No read-modify-write races.
- **Semantics preserved:** ttl/blockDuration ms→s conversion matches in-memory impl; hits freeze during block; `isBlocked` triggers on `hits > limit` (same request that exceeds is blocked); `timeToExpire`/`timeToBlockExpire` returned in seconds for Retry-After headers.
- **Route overrides:** `@Throttle` decorators untouched — they flow through the same storage.
- **Failure policy:** `local-fallback` (default) = bounded 10k-entry per-process Map, sweeps expired, warns ≤1/min that limits are NOT globally shared; `fail-open` allows; `fail-closed` blocks. Auth endpoints use the same global policy — noted as residual risk (§I).

## D. Security

- Credentials only via env vars; never logged (error messages from ioredis contain no password; config describer omits secrets — unit-tested).
- TLS supported (`rediss://` or `REDIS_TLS=true`); Redis must bind private interface — **documented, not enforced in code**.
- Dedicated namespace `nexbd:` prefix; application uses no destructive Redis commands (only `EVAL`, `PING`, `QUIT`).
- **Eviction:** rate-limit keys must not be evicted mid-window → recommend dedicated logical DB or instance with `maxmemory-policy volatile-lru`/`noeviction` for the throttle DB, or a separate Redis for cache vs counters. Documented in §G.
- Error responses to clients unchanged — Redis errors never reach HTTP responses (storage converts to policy decision).

## E. Tests — actual results

| Category | Result |
|---|---|
| Config validation (disabled/enabled/URL/auth/TLS/bad port/timeout/retry/db/policy/secret-masking) | **10/10 PASS** |
| Storage: Lua keys+args, blocked mapping, fail-open, fail-closed, fallback count/block, per-key isolation, 12k-key bound | **7/7 PASS** |
| Full backend suite | **88/88 PASS** (9 suites, incl. integration spec) |
| `tsc --noEmit` / `nest build` | **clean** |
| Live smoke (disabled mode): `/api/health` → `redis:{status:'disabled'}`, db ok; `/api/special-days/today` 200; web 200 | **PASS** |
| **NOT RUN:** real Redis connection, reconnection, command-timeout, multi-instance shared-counter, concurrent-load tests | No Redis server in this environment — integration tests marked NOT RUN, not fabricated |

## F. Performance

- No Redis present → **no latency/memory measurements possible**. Code path when disabled adds ~zero overhead (one boolean check in throttler factory; health probe skipped).
- Expected overhead when enabled: 1 `EVAL` per request per throttler (~0.5–1 ms LAN Redis) — **estimate, unmeasured**.
- ioredis `commandTimeout:3000` + `maxRetriesPerRequest:1` bound worst-case throttle latency.

## G. Production deployment

- **Network:** Redis on private subnet/VPC; security group allows 6379 only from app servers; never public.
- **Auth:** `requirepass` or ACL user with only `+ping +eval +get +set` on `nexbd:*` — no `FLUSHALL`/`CONFIG`/`KEYS *` for the app user.
- **Memory/eviction:** counters are tiny (~100 B/key × active trackers); set `maxmemory` ≥128 MB; use `volatile-lru` or dedicated instance — **do not use `allkeys-lru` on the throttle DB** (could evict live counters → limit bypass window).
- **Persistence:** `appendonly no` acceptable — losing counters on restart only resets rate windows (fail-safe direction: limits restart, not bypass).
- **Monitoring:** `/api/health` → `redis.status/latencyMs`; watch `requestsEnqueued`-style metrics later; alert on `disconnected`.
- **Outage response:** throttler degrades per `REDIS_THROTTLE_FAILURE`; app stays up; Oracle unaffected.
- **Credential rotation:** update `REDIS_PASSWORD`/ACL + rolling restart.
- **Persistence trade-off:** RDB/AOF only needed if you want counters to survive restart — not required for correctness.

## H. Rollback

```
# Immediate (no code change):
REDIS_ENABLED=false   # or unset — app reverts to in-memory throttler on next restart
```
Full revert: `git checkout` `app.module.ts`, `health.controller.ts`, `.env.example`; `npm rm ioredis`; delete `src/infrastructure/redis/`. No Oracle/data impact — Redis holds no persistent data.

## I. Outstanding risks

- **Multi-instance NOT verified** — needs ≥2 backend instances + real Redis (explicitly untested per honesty rules).
- Auth/OTP endpoints share the global failure policy; if you need stricter fail-closed for `/auth/*` specifically, that requires per-route storage selection — future work.
- `local-fallback` is per-process — during Redis outage with N instances, effective limit is N× configured. Documented in logs.
- Lua script correctness verified by mock only; real `EVAL` semantics (PTTL on missing key = -2 handled via `blockTtl > 0` guard) should be smoke-tested against live Redis before prod enable.
- `retryStrategy` retries indefinitely at ≤30s cadence — intentional for auto-recovery; monitor log volume during prolonged outage (error logs throttled to 1/10s).
