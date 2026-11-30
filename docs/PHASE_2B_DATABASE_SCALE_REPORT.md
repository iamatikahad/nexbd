# Phase 2B — Database Scale Report

## Execution plans (preserved)
- `scripts/explain-plan.mjs` fixed earlier (LAST_DONATED_AT, WALLET_USER_ID) — **10/10 queries plan cleanly**, zero full table scans. Result stands.

## wallet_transactions deep-dive
- Plan: `INDEX FULL SCAN DESCENDING` on PK (SYS_C0011807) + filter `WALLET_USER_ID = :u`, cost 2 at **3 rows**.
- **No dedicated index on WALLET_USER_ID** — Oracle scans the PK index descending and filters. At tiny volume this is optimal; at scale it degrades to scanning many non-matching rows.
- Real backend query likely also filters by wallet/user — verified column is `WALLET_USER_ID` (not `user_id`).

## Volume test
- Could not generate realistic wallet volume — inserting test transactions requires wallet/user fixtures and risks polluting dev data; **not done** (safety rule: no unapproved data changes).
- Honest assessment: plan is fine now; **recommend index `(wallet_user_id, id DESC)` only when row count justifies it** (e.g., >50k rows or measured slow queries). No index added — no measured evidence of need.

## Other scale notes
- All other hot queries use dedicated indexes (feed, chat, notifications, orders, friends, donors, videos, products) — plans already optimal.
- Pagination uses `FETCH FIRST` + ROW_NUMBER STOPKEY — scales with index, no filesort.
- Oracle pool: `pool-config.ts` configurable; utilization under load not instrumented this pass.

## Recommendations
1. Monitor `wallet_transactions` row growth; add `(wallet_user_id, id)` index when queries measurably slow.
2. Re-run `scripts/explain-plan.mjs` after significant data growth.
3. For true scale testing: staging DB clone with production-like volume.

## Rollback
- Read-only; nothing changed.
