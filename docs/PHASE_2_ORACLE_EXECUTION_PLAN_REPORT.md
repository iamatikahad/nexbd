# Phase 2 — Oracle Execution Plan Report (Corrected)

Tool: `scripts/explain-plan.mjs` — read-only EXPLAIN PLAN + DBMS_XPLAN against live `localhost:1521/MNC`. No schema/data changes.

## Script fixes applied (this pass)
Compared failing queries against live `USER_TAB_COLUMNS` and corrected the **script only** (schema untouched):

| Query | Was | Actual column | Fix |
|---|---|---|---|
| donorSearch | `d.last_donation_at` | `LAST_DONATED_AT` | ORDER BY corrected |
| walletTxns | `t.user_id` | `WALLET_USER_ID` | WHERE corrected |

## Final results — all 10 queries

| Query | Plan | Cost | Verdict |
|---|---|---|---|
| feed | INDEX RANGE SCAN DESC on POSTS PK + WINDOW NOSORT STOPKEY | 3 | GOOD |
| chatMessages | IDX_MESSAGES_CLIENT range scan + NESTED LOOPS ANTI on MSG_DEL_UQ | 6 | GOOD |
| conversations | IDX_CONV_MEMBERS_USER range scan | 1 | GOOD |
| donorSearch | INDEX RANGE SCAN `IDX_BLOOD_DONORS_GROUP` (blood_group+district_id) | 3 | GOOD — dedicated index used |
| notifications | IDX_NOTIFICATIONS_USER + index join | 4 | GOOD |
| products | INDEX FAST FULL SCAN IDX_PRODUCTS_CATEGORY + hash join | 3 | ACCEPTABLE (small table) |
| orders | IDX_ORDERS_BUYER range scan | 3 | GOOD |
| friends | FRIENDSHIPS_UQ range scan | 0 | GOOD |
| walletTxns | INDEX FULL SCAN DESCENDING (SYS_C0011807) + filter `WALLET_USER_ID` | 2 | ACCEPTABLE NOW — **watch item**: no dedicated index on WALLET_USER_ID; plan relies on tiny table (3 rows). If wallet_transactions grows, add `(wallet_user_id, id DESC)` index — do NOT add now without growth evidence. |
| videosFeed | IDX_VIDEOS_FEED range scan | 5 | GOOD |

## Successful vs failed
- **Successful: 10/10** after script correction (previously 8/10).
- Failed queries: none remaining.

## Findings
- Zero full table scans across all hot queries.
- Keyset pagination (`FETCH FIRST` + ROW_NUMBER) plans with STOPKEY — efficient.
- One watch item: walletTxns lacks a dedicated user index; fine at current size, flag for revisit at scale.
- No indexes created, no schema/data changes, no pool changes.

## Rollback
- `scripts/explain-plan.mjs` edits are additive corrections; revert via git if needed. DB untouched.
