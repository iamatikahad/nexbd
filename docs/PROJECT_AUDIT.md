# PROJECT_AUDIT — NexBD (Kignature LLC)

Audit date: 2026-11-25. Scope: existing monorepo, no rewrites performed.

## Stack (as found — preserved)

| Layer | Tech | Status |
|---|---|---|
| Frontend | Next.js 15.5 + React 19 (apps/web) | Working, production build on :3000 |
| Backend | NestJS + TypeScript (apps/backend) | Working on :4000, ~584 route decorators |
| Realtime | socket.io gateway (RealtimeModule, AiGateway) | Working |
| Database | Oracle via `oracledb` v6.10 driver | Working (pool logs on boot) |
| Mobile | Flutter app (apps/mobile, pubspec.yaml) | Scaffolded, not audited in depth |
| Shared | packages/shared | Present |

**Note:** The prompt preferred FastAPI for new Python services; per rules, the
working NestJS backend was preserved. No migration performed or recommended now.

## Structure

- `apps/backend/src/modules/` — 33 modules: admin, ai, auth, blood, business,
  chat, commerce, community, devplatform, documents, education, emergency,
  entertainment, family, food, friends, geo, health, healthcare, media,
  miniapps, notifications, payments, rewards, rides, services, settings,
  social, specialdays, support, travel, users, wallet.
- `apps/web/src/app/(app)/` — 36 top-level route groups (~55 page.tsx).
- `database/migrations/` — 20 numbered SQL migrations (001–020), last = blood donation.
- `docs/` — extensive existing docs: ARCHITECTURE.md, DATABASE.md,
  LOCAL_DEVELOPMENT.md, ORACLE_SETUP.md, SECURITY_AUDIT.md, PHASE0_AUDIT.md,
  BLOOD_DONATION.md, FEATURE_TRACKING.md, API_SPEC.md, DESIGN_SYSTEM.md,
  NEXBD_MODULE_FEATURE_PAGE_MASTER_LIST.md.

## Config & secrets

- `.env` + `.env.example` at repo root. Secrets (JWT, Oracle password) live in
  `.env` only — `.env.example` ships placeholders. OTP_DEV_MODE=true is
  development-only; production boot refuses OTP dev mode (enforced in code).
- CORS_ORIGINS=http://localhost:3000; NEXT_PUBLIC_API_URL=http://localhost:4000/api.

## Runtime state (verified)

- `npm run start` (backend) → Nest boot OK, Oracle pool created,
  `NexBD API listening on http://localhost:4000/api`, Swagger at /api/docs.
- `npm run start -p 3000` (web) → Next 15.5.29 ready; /dashboard, /blood return 200.
- Health endpoint: GET /api/health → 200.

## Known issues / gaps (carried forward, not regressions)

1. No SMS/push gateway — OTP works only in dev-console mode.
2. No maps provider integration — geo is coordinate-based only.
3. English-only UI (Bengali font stack present, no i18n).
4. No offline/PWA store for web.
5. `specialdays` module has controller/module but service file listing anomaly.
6. Frontend bundle: chat page is heavy (~176 kB first load) — candidate for
   lazy-loading pass in Phase 5.
7. Docker/deploy artifacts not yet present — Phase 8 adds them.

## Verdict

Project is functional and significantly more complete than a greenfield audit
would assume. Optimization should be incremental: performance, tests,
observability, and packaging — not rewrites.
