# Phase 2 — Rate Limit Analysis

## Configuration (verified in code)
- `apps/backend/src/app.module.ts:57-63` — `ThrottlerModule.forRootAsync`: **one global throttler, ttl=60 000 ms, limit=300 requests per tracker key per minute**.
- Tracker key = client IP (default NestJS throttler behavior).
- Storage: `redis.enabled ? RedisThrottlerStorage : undefined` → **in-memory (per-process) storage** because Redis is not installed/enabled on this machine. In multi-instance deployment without Redis, limits would be per-instance — documented limitation, not a bug.
- No endpoint-specific `@Throttle` overrides found except auth controller decorators (verified by grep).
- No env var controls the limit — it is hardcoded `300`. Mode B (isolated capacity test) therefore **requires a code/config change that was NOT made**; see below.

## Error classification from load test (all from one IP — load-generator bottleneck by design)
Every non-200 response was **HTTP 429 (throttled)**. Zero 4xx-other, zero 5xx, zero network errors across ~55k requests.

## Mode A — Production security behavior (measured, `GET /api/health`, 5 s per level, single IP)

| Concurrent | Total req | 200 OK | 429 | Other 4xx | 5xx | Net err | p50 ms | p95 ms | p99 ms | RPS |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 3,519 | 300 | 3,219 | 0 | 0 | 0 | 1.0 | 3.2 | 5.6 | 704 |
| 5 | 7,914 | 0 | 7,914 | 0 | 0 | 0 | 2.5 | 7.2 | 12.2 | 1,583 |
| 10 | 12,058 | 0 | 12,058 | 0 | 0 | 0 | 3.2 | 8.8 | 15.9 | 2,412 |
| 25 | 9,548 | 0 | 9,548 | 0 | 0 | 0 | 11.3 | 27.0 | 41.0 | 1,910 |
| 50 | 9,681 | 0 | 9,681 | 0 | 0 | 0 | 23.4 | 43.5 | 61.1 | 1,936 |
| 100 | 11,208 | 0 | 11,208 | 0 | 0 | 0 | 40.1 | 67.7 | 103.0 | 2,242 |

## Interpretation
- The 300/min allowance was consumed in the first ~0.4 s of the 1-concurrent run; all subsequent levels ran fully saturated → all-429. **Levels are not independent capacity measurements** — they measure the throttled-rejection path.
- Rejection path is fast and stable: even at 100 concurrent, p50=40 ms, p99=103 ms, zero 5xx, zero socket errors. The app does not degrade under rejection load.
- **No backend failure, no DB bottleneck, no 5xx observed.** The limiter is the bottleneck — by design.
- Latency rises with concurrency on the reject path (queueing in Node), still trivial.

## Mode B — Controlled capacity benchmark: NOT RUN (honest)
- Requires bypassing/raising the 300/min limit, which is hardcoded with no env override.
- Options (not executed): (a) add `THROTTLE_LIMIT` env var defaulting to 300 and run an isolated instance; (b) distributed load across many source IPs; (c) temporarily patch + revert. All change code/config — deferred pending approval.
- **No capacity numbers beyond the 300-allowed-requests/minute window are claimed.**

## Recommendations
1. Add `THROTTLE_LIMIT`/`THROTTLE_TTL` env vars (default 300/60 s) to enable approved test environments without touching prod defaults.
2. Consider a dedicated higher-limit bucket for `/api/health` if uptime probes share the global bucket (currently health checks consume user quota — verify whether health endpoint is exempt; it is NOT exempt by default).
3. When Redis is enabled, throttler becomes globally consistent across instances.

## Rollback
- Read-only analysis + load test; no config/code changed.
