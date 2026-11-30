# NexBD Engineering Audit — 2026-11-30

Scope: `apps/backend` (NestJS + Oracle 12c, ~36 modules, ~16.8k LOC services/controllers), `apps/web` (Next.js 15.5.29), `database/migrations` (010 applied).

## 1. Architecture report
- **Strengths**: clean modular NestJS layout (module → controller/service/dto); global `OracleService` abstraction (pool, `query`/`execute`/`transaction`, OUT_FORMAT_OBJECT, CLOB/NCLOB-as-string); JWT guard + roles guard reused; global ValidationPipe; centralized API client + token refresh on web; shared UI primitives (`PageHeader`, `Modal`, `Avatar`, `SignedImage`, `Empty`, `Spinner`); single shared app-shell sidebar; Socket.IO realtime gateway.
- **Weaknesses**: `chat-advanced.service.ts` (1370 LOC) and `chat.service.ts` (839) are god-objects mixing conversations/messages/reactions/polls/calls/folders/drafts/scheduled/encryption/business — SRP violation; `marketplace.service.ts` (1267) similar. Frontend chat page is a single 2500-line component — maintainability risk, though functionally complete.

## 2. OOP / SOLID compliance
- **DI**: proper NestJS constructor injection throughout. ✅
- **SRP**: violated in chat/marketplace mega-services (see above). Partial elsewhere.
- **DIP**: good — services depend on `OracleService` abstraction, not driver directly (except type imports).
- **Encapsulation**: services expose public methods only; private helpers used. ✅
- **Patterns present**: Repository-ish (OracleService), Observer (Socket.IO emit), Strategy-lite (payment providers via config), Guard (JWT/Roles). Missing: formal repository interfaces per aggregate, factory for payment providers, DTO mapper layer.

## 3. Algorithm gap analysis
| Area | Current | Needed | Priority |
|---|---|---|---|
| Moments feed | chronological + like counts | engagement-weighted ranking (recency × likes × recency decay) | P2 |
| Search | `LIKE '%q%'` | Oracle Text / indexed prefix search; trigram for Bengali | P2 |
| Chat | indexed queries + pagination (`before=`) | fine; add cursor-based convo list paging | P3 |
| Ride matching | nearest-driver query | spatial index (Oracle Spatial or geohash column) | P2 |
| Blood donor | filter query | same geo problem | P2 |
| Payment fraud | none | rules engine (velocity, amount anomaly) on wallet/payments | P1 |
| Notifications | insert-only | priority queue + digest batching | P3 |
| Market ranking | default order | sales×rating sort, already partly present | P3 |

## 4. Performance bottleneck report
- **~103 ORDER BY queries lack FETCH FIRST/LIMIT** — list endpoints can return unbounded rows. Highest systemic risk.
- **N+1 patterns**: `social.service` hashtag upsert loop (per-tag SELECT+INSERT/UPDATE inside txn); similar member/lookup loops in friends/media/services. Each is 2–3 round-trips per item.
- **No caching layer** — settings/profile/geo lookups hit Oracle every request.
- Pagination exists for messages (`before=`) and some lists; conversation list is unbounded.
- Indexes: function-based indexes exist on PRODUCTS/RESTAURANTS NAME; national-charset columns (NVARCHAR2) can't use those indexes for `UPPER()` — search perf on Bengali names needs review.

## 5. Security risk report
- JWT access/refresh with rotation + blacklist — good.
- helmet, CORS allowlist, ValidationPipe whitelist — good.
- Rate limiting on auth — present (login lockout observed in tests).
- OTP dev-mode gated to non-production — good.
- Risks: no global throttler on all endpoints; media signed-URL ACL needs audit; SQL is parameterized everywhere (verified — no concat of user input found).
- `ORACLE_PASSWORD` in `.env` — local-only, acceptable; ensure never committed (check .gitignore).

## 6. Prioritized improvement plan
- **P0 (done previously)**: Unicode national-charset fix (migration 010) — unblocked Bengali/emoji globally.
- **P1**: Cap unbounded list queries (add `FETCH FIRST n ROWS ONLY` defaults); batch hashtag upsert; add @nestjs/throttler global guard; payment fraud rules stub.
- **P2**: Split chat-advanced.service into focused services (reactions/polls/calls/folders); add Redis-free in-memory cache for settings/geo; geo indexing for rides/blood.
- **P3**: Feed ranking, notification batching, repository interfaces, frontend chat page decomposition.

## Incremental implementation log
- 2026-11-30: audit produced. No blind rewrites; changes gated on tests.
