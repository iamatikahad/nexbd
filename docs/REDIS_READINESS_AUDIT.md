# Redis Readiness & Caching Architecture Audit

**Date:** 2026-02-20 · **Scope:** `apps/backend` (NestJS 11 + node-oracledb + Oracle)
**Mode:** READ-ONLY audit. No Redis installed, no deps added, no endpoint changed.

## 1. Existing Redis integration status

| Check | Result |
|---|---|
| Redis server installed/configured | **No** — no `REDIS_*` env vars, no compose file, no infra config |
| Redis client dependency | **None** — not in `package.json` |
| Cache abstraction | **None** — no `CacheModule`, no custom cache service; every read hits Oracle |
| Env-based config | **Yes** — `@nestjs/config` + `dotenv` throughout (`ConfigService` in OracleService, JWT, etc.) |
| Docker/on-prem Redis feasible | Yes — trivial (`redis:7` container or on-prem VM); backend already env-driven |
| Failure handling | N/A today; design must treat Redis as **optional/ degradable** (see §3) |

**Adjacent finding:** `@nestjs/throttler` v6 is active (`app.module.ts:53` — 300 req/60s global, stricter on auth routes) but uses the **default in-memory storage**. Rate limits are per-process and reset on restart — fine for single instance, **incorrect once horizontally scaled**. Redis is the standard fix (`@nest-lab/throttler-storage-redis` or custom storage).

## 2. Cache candidate matrix

Sensitivity legend: 🟢 safe · 🟡 needs care · 🔴 do not cache

| Candidate | Read freq | Write freq | Sensitivity | Suggested TTL | Invalidation | Stale risk | Benefit |
|---|---|---|---|---|---|---|---|
| Public profile / user lookup (`users` by id/username) | Very high | Low | 🟡 PII — cache minimal fields only (username, avatar, display_name, verified) | 5–15 min | Write-through on profile update + version key | Low | High — every page hits `/users/me`-adjacent lookups |
| Feed post data | High | Medium | 🟢 | 1–5 min | Tag-based (`feed:{userId}`) invalidated on new post/follow | Medium — acceptable for social feed | High — `POST_SELECT` has 3 correlated subqueries/row |
| Dashboard/module summaries (blood stats, wallet balance header) | High | Medium | 🟡 aggregates only, never per-user secrets | 60–300 s | Invalidate on related write; short TTL as backstop | Low-medium | Medium |
| Lookup/config data (blood groups, categories, countries, feature flags, `special_day_events`) | High | Very low | 🟢 | 1–24 h | Manual/version-key bump on admin write | Very low | Medium-High — near-free win |
| Rate limiting counters | Very high | Very high | 🟢 counters only | window-based | N/A (self-expiring) | None | **High — required for multi-instance correctness** |
| OTP codes / verification state | Medium | Medium | 🔴→🟡 short-lived secrets; Redis OK *only* with TTL ≤10 min, no persistence, encrypted transit | ≤10 min | Single-use delete on consume | Low | Medium — removes Oracle writes on auth path |
| Session/refresh tokens | High | Medium | 🔴 token hashes — caching adds revocation-lag risk; **keep in Oracle** (current `refresh_tokens` table already correct) | — | — | — | **Do not cache** |
| Wallet balance / payments | High | High | 🔴 financial — never serve stale balances | — | — | — | **Do not cache** |
| Chat messages | Very high | Very high | 🔴 real-time correctness via socket.io | — | — | — | **Do not cache** (socket + Oracle already correct) |

## 3. Oracle consistency rules (design contract for any future cache)

- **Oracle is source of truth.** A DB write is acknowledged only after Oracle commit — never after cache write.
- Invalidation order: DB commit → then cache delete/version-bump. On cache failure post-commit: log + rely on TTL expiry (never roll back a committed write because Redis failed).
- Cache miss → read Oracle → populate with TTL. Stampede prevention: `SET key val NX EX ttl` lock or single-flight per key (NestJS `CacheModule` doesn't do this — custom wrapper needed).
- Redis outage → all cache reads/writes must fail-open to Oracle. Circuit-breaker or simple try/catch with metrics; **no endpoint may 500 because Redis is down**.
- Multi-instance: all instances share one Redis → consistent rate limits and cache; no per-instance divergence.
- No write-back caching for financial/auth data, ever.

## 4. Security requirements

- Bind Redis to private interface / Docker network only — **never expose port 6379 publicly**.
- `requirepass` + ACL user per environment; TLS (`rediss://`) if crossing hosts; AUTH token via env var, never in repo.
- Key namespace: `nexbd:{env}:{module}:{entity}:{id}` — prevents cross-env collisions.
- `maxmemory-policy allkeys-lru` for cache keys; **separate logical DB or instance for throttler counters** (they must not be evicted mid-window).
- Never cache: passwords, token hashes, OTP plaintext beyond TTL, wallet balances, KYC data.
- Monitor `used_memory` vs `maxmemory`; alert at 80%.

## 5. Capacity & deployment (estimates — not measurements)

- **Memory estimate:** user-profile cache ≈ 1–2 KB/entry. 50k users × hot subset (~20%) ≈ 10–20 MB — trivially small. Feed/dashboard caches dominate; budget **256 MB–1 GB** `maxmemory` for headroom. *Estimate only — measure after implementation.*
- **Connections:** backend pool is Oracle-side; Redis client pool ~10–20 conns per instance (`ioredis` default is fine).
- **Persistence:** `appendonly no` / RDB snapshots optional — cache is rebuildable; throttler counters can lose state on restart (acceptable).
- **HA:** single Redis + Sentinel, or managed Redis, when scaling past one app instance. Not needed for current single-instance localhost/prod.
- **Deployment:** `redis:7-alpine` container or on-prem VM; add `docker-compose.yml` service + `REDIS_URL` env. On-prem: standard VM, no special hardware at this scale.
- **Monitoring:** `INFO memory`, `connected_clients`, evictions; expose via existing health endpoint pattern (`/api/health` extension, P2).

## 6. Risks & limitations

- In-memory throttler today means rate limits reset on deploy/restart and don't share across instances — Redis fixes correctness but adds a hard runtime dependency (must fail-open).
- Cache invalidation bugs cause **stale social/financial-adjacent data** — mitigate with short TTLs + invalidation-on-write for everything user-visible.
- `nationalizeBinds`/NVARCHAR lesson applies: cache keys must be encoding-stable (use numeric IDs, not Unicode names).
- No benchmarks exist for cache benefit — expected wins are qualitative (fewer Oracle round-trips on hot reads); measure p95 before/after any implementation.

## 7. Implementation roadmap (future phase — NOT this audit)

1. **P2-a:** Add `REDIS_URL` env + `ioredis`/`cache-manager` wrapper service with fail-open semantics + `/health` Redis ping. No endpoint changes.
2. **P2-b:** Move throttler storage to Redis (correctness fix for multi-instance).
3. **P2-c:** Cache read-only lookups (categories, feature flags, public profile minimal fields) with TTL + invalidation hooks.
4. **P2-d:** Feed/dashboard caching with tag invalidation — only after P2-a/b prove stable.
5. Each step: feature-flagged, reversible, Oracle remains source of truth.

**Blockers:** none for audit. Implementation requires approval + a Redis instance (local Docker or on-prem).
