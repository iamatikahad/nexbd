# OPTIMIZATION_PLAN — NexBD

Ordered by impact-per-effort. All items are incremental and reversible.

## P0 — Done / verified this session
- [x] Full-stack localhost run (backend :4000, web :3000, Oracle pool OK)
- [x] Blood donation module end-to-end (routes, pages, migration 020, verify)
- [x] Dashboard + explore redesign; nav-dock scoped to dashboard
- [x] Blood dashboard modernized (stats grid, glass cards, module links)
- [x] Runtime icon crash fixed (invalid icon name)

## P1 — Near-term (high value, low risk)
1. **Expand integration tests** — `api.integration.spec.ts` covers auth+core;
   add per-module smoke tests (blood, chat, payments) using existing harness.
2. **Bundle diet** — `/chat` first-load ~176 kB; lazy-load message composer,
   media picker; audit `optimizePackageImports` coverage.
3. **Env validation** — add startup schema check (zod/class-validator) so a
   missing `JWT_ACCESS_SECRET` fails fast instead of silent default.
4. **Pagination audit** — ensure every list endpoint accepts limit/cursor;
   add keyset pagination where OFFSET is used on large tables.
5. **Frontend error boundaries** — wrap route segments so one bad page
   doesn't white-screen the shell (the 127.0.0.1 client exception seen today).

## P2 — Medium term
6. **Redis cache layer** — cache read-heavy endpoints (dashboard stats,
   special-days, donor search) behind env-flagged adapter; graceful fallback.
7. **Background jobs** — extract scheduled work (OTP cleanup, reward expiry,
   camp reminders) into a worker queue (BullMQ or DB-backed job table).
8. **Structured logging** — pino logger with request-id, module tag;
   ship to file/stdout JSON for later aggregation.
9. **API versioning** — formalize `/api/v1` prefix plan before external clients.
10. **i18n groundwork** — extract UI strings; bn/en catalogs (Bangla-first).

## P3 — Scale preparation (design now, build when measured need)
11. Socket.io Redis adapter for multi-instance realtime.
12. Object storage (S3-compatible) for media offload + CDN.
13. Load test harness (k6/artillery) against staging Oracle replica.
14. Dockerfile + docker-compose for dev parity; CI pipeline (lint, typecheck,
    build, integration tests).
15. Backup/restore runbook for Oracle (RMAN or Data Pump exports).

## Explicitly NOT doing (per constraints)
- No FastAPI rewrite — NestJS backend is working; hybrid only if a Python
  service is genuinely needed later.
- No DB engine swap — Oracle stays mandatory; oracledb thin mode default.
- No Kafka/K8s/microservices — monolith scales via pooling + caching first.
- No secrets in repo — `.env` stays untracked; rotate OTP/payment secrets
  before any deploy.

## Verification gates per phase
Each P1+ item must: pass `npm run build` (web) + `nest build` (backend),
run integration spec, and be smoke-tested on localhost before marking done.
