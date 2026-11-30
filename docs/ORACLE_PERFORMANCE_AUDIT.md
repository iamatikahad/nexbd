# Oracle Performance Audit — NexBD Backend

**Date:** 2026-02-20 · **Scope:** `apps/backend` (NestJS + node-oracledb), 33 modules, ~584 routes
**Mode:** read-only audit. No schema changes, no production data touched, no credentials exposed.

## 1. Connection pool (`src/database/oracle.service.ts`)

| Setting | Value | Assessment |
|---|---|---|
| `poolMin` / `poolMax` | 1 / **10** | Hardcoded. Fine for dev/small load; **undersized for 10–50k users under concurrent traffic** — see recs |
| `poolIncrement` | 1 | Slow ramp-up; each new connection costs a round-trip |
| `poolTimeout` | 60s | Idle reaping OK |
| `queueTimeout` | 30s | Requests beyond 10 concurrent DB ops wait ≤30s then error — acceptable fail-fast |
| Query timeout | **none** | `QueryOptions.timeoutMs` exists but is **dead code** — never passed by callers, and `conn.execute` has no timeout option anyway. A runaway query holds a pooled connection indefinitely |
| Leaks | none found | Every `query`/`execute`/`transaction`/`healthCheck` closes its connection in `finally` |

**Recommendations:**
- Make `poolMax`/`poolMin`/`poolIncrement` env-configurable (`ORACLE_POOL_MAX` etc.) — one-line change, reversible.
- Consider `poolIncrement: 2` and `poolMin: 2` for prod to avoid cold-start latency.
- Real fix for runaway queries: statement timeout via `oracledb` `execute` doesn't support it; use `DBMS_SESSION`/resource limits or a wrapper `Promise.race` that destroys the connection on timeout (mark for P2 — needs care to avoid leaking the conn).

## 2. Query patterns — high-traffic endpoints

**Good (verified):**
- `social.feed` — single query, cursor pagination (`p.id < :cursor`), `FETCH FIRST :lim` capped at 50. Visibility via `IN` subqueries on indexed `friendships`.
- `chat.listMessages` — `FETCH FIRST` capped 100, `idx_messages_conv(conversation_id,id)` covers ordering; `NOT IN message_deletions` is a per-statement subquery, not per-row.
- `blood/donors` search — clamped limit 1–50, `OFFSET/FETCH NEXT`, covered by `idx_blood_donors_group(blood_group,district_id)` + `idx_blood_donors_status(status,availability)`.
- Admin/report endpoints — bounded (≤50/≤200) or legitimate aggregates.

**Correlated subqueries (acceptable at current scale, watch at growth):**
- `POST_SELECT` in `social.service.ts` runs 3 scalar subqueries **per post row**: `LISTAGG` on `post_media` (indexed `idx_post_media_post`), `liked_by_me` on `post_likes` (covered by `UNIQUE(post_id,user_id)`), `saved_by_me` on `saved_posts` (`UNIQUE(user_id,post_id)` usable). At limit ≤50 that's ≤150 index lookups per feed page — fine now; if feed limit grows or p95 degrades, rewrite as `LEFT JOIN` aggregates.
- `chat.MSG_SELECT` — 4 joins (messages→users, reply message→users) all PK/index lookups; fine.

**N+1 / sequential-write patterns (bounded, low risk):**
- `chat.service.ts:105,136` — member inserts looped inside a transaction (member count small).
- `chat.service.ts:216` — `addMembers` sequential `execute` per userId (admin action, rare).
- `social.service.ts` createPost — hashtag/mention inserts looped (≤30/≤10 caps).
- `marketplace.service.ts:315,327` — cart/order item loops (cart size bounded by user).
- None are on hot read paths; converting to bulk `INSERT ALL`/arrays is a P2 optimization, not urgent.

## 3. Index audit

Existing coverage is **strong**: ~120 indexes across 20 migrations — covering indexes on all hot FKs (`messages(conversation_id,id)`, `conversation_members`, `friendships` both directions, `orders` buyer/seller/status, blood module fully indexed).

**Candidate indexes (evidence-gated — DO NOT create blindly):**

| Candidate | Supporting query | Evidence needed first |
|---|---|---|
| `message_deletions(user_id, message_id)` | `listMessages` `NOT IN (… WHERE user_id=:me)` — current `UNIQUE(message_id,user_id)` forces skip-scan/full-index scan | EXPLAIN PLAN on a user with many deletions; table is tiny now — **low priority** |
| `posts(is_deleted, id)` or `(visibility, id)` | `feed` filters `is_deleted=0` + `id < cursor` + visibility OR-chain; `idx_posts_author` doesn't cover feed ordering | EXPLAIN PLAN — Oracle may already use PK descending scan + filter; feed is cursor-paginated so cost is bounded per page |
| Composite on `blood_donors(blood_group, district_id, availability)` | donor search already uses two separate indexes | Only if EXPLAIN shows multi-index AND cost; current separate indexes likely sufficient at 10–50k users |

**No redundant indexes confirmed** in spot check; UNIQUE constraints double as indexes (post_likes, saved_posts, follows, message_deletions).

## 4. Measurements

- **No query-level benchmarks fabricated.** What was actually verified: pool config code, index definitions in migrations, query shapes via source inspection, both servers live (`/api/health` → 200).
- To get real numbers: run `EXPLAIN PLAN` + `DBMS_XPLAN.DISPLAY` on the feed/messages/donor-search queries against representative data, and enable Oracle SQL trace or AWR on staging. Blocker: requires DB access credentials in `.env` (present locally) — recommend a scripted `EXPLAIN PLAN` run as next step, not ad-hoc.

## 5. Risks & next steps

**Risks:**
- `poolMax: 10` hardcoded — first concurrency wall for 10k+ users.
- No statement timeout — one bad query can starve the pool.
- `nationalizeBinds` wraps every string as NVARCHAR — prevents index use on VARCHAR2 columns in some predicates (known trade-off for Unicode correctness; flagged in code comments).

**Recommended next steps (P2, all reversible):**
1. Env-configure pool sizing + `poolIncrement`.
2. Scripted EXPLAIN PLAN pass on top-10 endpoints → data-driven index decisions.
3. Evaluate statement-timeout wrapper for `query()`/`execute()`.
4. If feed p95 degrades: rewrite `POST_SELECT` subqueries as joins.
