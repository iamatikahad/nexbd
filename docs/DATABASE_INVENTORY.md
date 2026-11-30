# DATABASE_INVENTORY — NexBD Oracle schema

Engine: **Oracle Database** (mandatory). Driver: `oracledb` v6.10 (thin/thick).
Connection: `ORACLE_USER`/`ORACLE_PASSWORD`/`ORACLE_CONNECT_STRING` from `.env`.
Optional thick mode: `ORACLE_CLIENT_LIB_DIR`.

## Migrations (database/migrations/, applied via `npm run db:migrate`)

| # | File | Domain |
|---|------|--------|
| 001 | core.sql | users, auth/OTP, sessions, media, notifications base |
| 002 | social_chat.sql | friends, conversations, messages |
| 003 | commerce.sql | products, orders baseline |
| 004 | platform.sql | settings, roles/permissions, audit |
| 005 | rides_fix.sql | rides corrections |
| 006 | chat_advanced.sql | groups, media messages, typing/presence |
| 007 | group_approval.sql | group join approval flow |
| 008 | favorite_chats.sql | pinned/favorite chats |
| 009 | chat_settings.sql | per-chat settings |
| 010 | unicode_national_charset.sql | Unicode/Nchar support |
| 011 | messenger.sql | messenger parity features |
| 012–014 | profile_cover/photos/system | profile media system |
| 015 | post_interactions.sql | likes/comments/saves on posts |
| 016 | friend_lists_snooze.sql | friend lists, snooze |
| 017 | phase1_commerce.sql | market/deals/orders expansion |
| 018 | superapp_foundation.sql | cross-module foundation tables |
| 019 | special_day_banners.sql | special-day banner registry |
| 020 | blood_donation.sql | blood donors, requests, responses, donations, orgs, camps, hospitals, blood banks, certificates, admin queues |

## Query layer

- `apps/backend/src/database/` — OracleService with connection pooling
  (pool created at boot; logged "Oracle connection pool created").
- Bind variables used throughout; Oracle reserved-word bind names
  (`:desc`, `:by`, `:type`) previously caused failures — fixed during blood
  module work; keep avoiding reserved words as bind names.
- Column names are lowercase-insensitive in Oracle but code normalizes
  camelCase ↔ lowercase keys at service boundaries.

## Optimization recommendations (Phase 3, pending implementation)

1. Index review on hot paths: `blood_requests(status, bloodgroup)`,
   `messages(conversationid, createdat)`, `notifications(userid, read)`,
   `reward_entries(userid)`.
2. Cursor/keyset pagination for lists >500 rows (chat history, admin queues).
3. `EXPLAIN PLAN` baseline for the top 20 queries; capture in DATABASE.md.
4. Connection pool sizing: `poolMin/poolMax` env-driven for prod.
5. Migration runner already exists (`database/scripts/migrate.js`) — keep
   additive-only migrations; never edit applied migrations.

## Backup / recovery

Not yet scripted. Recommended: nightly RMAN/full export + WAL archive to
object storage; document restore drill before production.
