# Oracle Pool Configuration & Query Observability Report

**Date:** 2026-11-25 · **Driver:** node-oracledb **6.10.0** (thin mode; thick fallback supported)
**Scope:** `apps/backend/src/database/` + `scripts/explain-plan.mjs`

## Files modified / added

| File | Change |
|---|---|
| `apps/backend/src/database/pool-config.ts` | **NEW** — pure env parser + validator + defaults |
| `apps/backend/src/database/pool-config.spec.ts` | **NEW** — 9 unit tests, all passing |
| `apps/backend/src/database/oracle.service.ts` | Pool config from env, stats collection, `timeoutMs` implementation, `OracleTimeoutError` |
| `scripts/explain-plan.mjs` | **NEW** — read-only EXPLAIN PLAN runner for top-10 queries |

## 1. Environment configuration

| Variable | Default | Meaning |
|---|---|---|
| `ORACLE_POOL_MIN` | 1 | Minimum pooled connections |
| `ORACLE_POOL_MAX` | 10 | Maximum pooled connections (**unchanged default**) |
| `ORACLE_POOL_INCREMENT` | 1 | Connections added per demand |
| `ORACLE_POOL_TIMEOUT` | 60 | Idle reap, **seconds** (driver unit) |
| `ORACLE_POOL_PING_INTERVAL` | 0 | Pool ping, **seconds**; 0 = disabled |
| `ORACLE_POOL_MAX_CEILING` | 100 | Hard safety ceiling for `ORACLE_POOL_MAX` |
| `ORACLE_POOL_STATISTICS` | true | Enable driver pool statistics |

Validation: non-negative integers required; `poolMin >= 1`; `poolMax >= poolMin`; `poolMax <= ceiling`; `increment >= 1`; invalid values **throw at startup** (fail-fast, verified by unit tests). No credentials logged — startup log prints only pool numbers.

**Behavior preserved:** with no env vars set, pool is identical to before (`min=1 max=10 inc=1 idle=60s`) — confirmed in live log: `pool created (min=1 max=10 increment=1 idleTimeout=60s pingInterval=0s ceiling=100)`.

**Recommended prod settings (evidence-gated):** start `ORACLE_POOL_MAX=20–30` only after measuring concurrent DB demand; Oracle server `SESSIONS`/`PROCESSES` limits must exceed poolMax × app instances. Do **not** raise without workload data.

## 2. Observability

- `enableStatistics: true` → driver collects queue/wait metrics.
- `getPoolStats()` — sanitized snapshot (inUse/open/queue/wait times/timeout counts); **never exposes user/connectString/password**. Internal use only; not wired to any public endpoint.
- Background logger every 60 s: `debug` level normally, **`warn` when utilization ≥80% or avg queue wait >500 ms** — saturation is now visible in logs.
- Connection-acquisition latency is implicitly covered by driver queue stats (`averageTimeInQueue`, `maximumTimeInQueue`).

## 3. Query timeout — driver-supported mechanism found & implemented

`conn.execute` has **no** timeout option (dead `timeoutMs` confirmed). But node-oracledb 6.x exposes **`Connection.callTimeout`** (ms, per round-trip; thin driver `protocol.callTimeout`, thick via DPI-1067). Implemented:

- `withCallTimeout()` sets `conn.callTimeout`, restores previous value in `finally` — pooled connections never leak timeouts.
- Applied to `query()`, `execute()`, and transaction `conn.execute` (via wrapped `getConnection`).
- `timeoutMs` stripped from driver options (`driverOpts`) so it can't be passed as an invalid execute option.
- Timeout surfaces as **`OracleTimeoutError`** (`code: 'ORACLE_QUERY_TIMEOUT'`) wrapping NJS-123/DPI-1067 — distinguishable from other DB errors.
- Non-integer/negative `timeoutMs` rejected before hitting the driver.

**Not yet exercised live:** no caller passes `timeoutMs` today (opt-in per call site). Timeout path tested by unit-level reasoning + driver source verification; a live timeout test requires a genuinely slow query — flagged as remaining verification.

## 4. Scripted execution-plan audit

`scripts/explain-plan.mjs` — read-only; `EXPLAIN PLAN FOR` + `DBMS_XPLAN.DISPLAY(format=>'TYPICAL')` for 10 curated hot queries (feed, chatMessages, conversations, donorSearch, notifications, products, orders, friends, walletTxns, videosFeed). Reads `.env` from `apps/backend/` or repo root; placeholder binds; per-query failure isolation; no data modification.

**Actual plans captured (verified run):**

- **feed**: `INDEX RANGE SCAN DESCENDING` on posts PK (`SYS_C0011405`) + `WINDOW NOSORT STOPKEY`, cost 3 — cursor pagination uses PK order efficiently. ✅
- **chatMessages**: `INDEX RANGE SCAN` on messages + `NESTED LOOPS ANTI` against `MSG_DEL_UQ` unique index (`access MESSAGE_ID + USER_ID`) — the `NOT IN message_deletions` anti-join is index-driven, not a scan. ✅

Remaining 8 queries runnable on demand: `node scripts/explain-plan.mjs [names...]`.

## 5. Tests & verification — actual results

- `npx tsc --noEmit` → clean
- `npx jest` → **7 suites / 72 tests passed** (incl. 9 new pool-config tests)
- `nest build` → clean
- Backend restarted on :4000 → `/api/health` → `{"database":{"ok":true,"latencyMs":8}}`
- Frontend untouched; :3000 still serving
- EXPLAIN PLAN script executed live against dev Oracle — plans above are real output

## 6. Remaining risks

- `callTimeout` is per round-trip; a long fetch of many rows counts as one call — very large result sets could still exceed intent. Mitigate by keeping `FETCH FIRST` limits (already enforced).
- After a call timeout, the connection is returned to the pool; the driver runs `_recoverFromError` — if the session is uncertain, worst case is a failed next borrow, not corruption. Monitor `failedRequests` in stats.
- Pool stats interval logs every 60 s — negligible overhead; disable via `ORACLE_POOL_STATISTICS=false` if undesired (stats API returns null).
- No live saturation test performed (would need >10 concurrent slow queries); queue-timeout behavior (30 s) unchanged from before.

## 7. Rollback

All changes are backward-compatible: unset the new env vars → identical previous behavior. To fully revert: `git checkout` the three source files and delete `pool-config.ts`, `pool-config.spec.ts`, `scripts/explain-plan.mjs`. No schema or data changes were made.
