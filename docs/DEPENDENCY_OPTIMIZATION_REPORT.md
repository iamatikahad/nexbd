# Dependency Optimization Report

## Frontend deps — all retained (verified usage)
- `next`, `react`, `react-dom` — core.
- `@heroicons/react` — solid-icons.tsx. `lucide-react` — icons.tsx. `qrcode` — blood/card, friends, profile. `socket.io-client` — chat. All live.
- Dev: `@playwright/test` (test tooling), types — retained.

## Backend deps — audit
- Retained: all NestJS packages, `bcryptjs`, `class-validator/transformer`, `compression` (main.ts), `helmet`, `ioredis` (redis infra), `oracledb` (primary DB), `rxjs`, `socket.io`.
- **Flagged**: `uuid` and `dotenv` show zero direct imports in `src/`. Not removed — possible transitive/config usage (e.g., nest CLI, scripts). Recommend `npm ls uuid dotenv` + grep of `dist/` and scripts before removal.
- `@nestjs/swagger` retained — used for API docs decorators.

## No dependency was removed this pass
Removal without a full transitive/dynamic-usage trace risks breaking runtime config loading; flagged items documented instead.
