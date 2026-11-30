# NexBD Architecture

## Overview

Monorepo (npm workspaces), localhost-first. Three apps + shared packages:

```
apps/backend   NestJS 11 REST API + Socket.IO gateway + Oracle data layer
apps/web       Next.js 15 (App Router) responsive web client
apps/mobile    Flutter app (foundation; SDK not installed on dev machine)
packages/shared Shared TS types, constants, validation schemas
database/      Versioned SQL migrations + seeds + runner scripts
```

## Backend layering (per module)

```
Controller → Service → OracleService (pool) → Oracle 12c
                ↘ DTOs (class-validator)   ↘ Guards/Decorators
                ↘ RealtimeGateway (Socket.IO) for live events
```

- `OracleService` (`src/database/oracle.service.ts`): singleton pool (min 1 / max 10),
  `query()` / `execute()` / `transaction()` helpers, health check. All SQL parameterized.
- Global guards: `JwtAuthGuard` (Bearer JWT → loads user + roles from DB),
  `RolesGuard` (`@Roles(...)`). `@Public()` opts out.
- Global `ResponseInterceptor` wraps responses as `{ success, data, timestamp }`;
  `AllExceptionsFilter` maps errors (never leaks Oracle internals to clients).
- `RealtimeGateway` (`/realtime`): JWT-authenticated sockets; presence
  (`users.is_online`, `last_seen_at`), `conversation:join/leave`, `typing`,
  `message:new|edited|deleted|reaction|pinned|read` room events.

## Auth model

- Phone (+880 BD format) or email registration; phone requires OTP (dev provider
  returns `devOtp` in response when `OTP_DEV_MODE=true`; OTPs SHA-256 hashed,
  TTL + attempt limits).
- Access JWT (15 min default) + refresh JWT (7 days) with **rotation** — refresh
  tokens stored as SHA-256 hashes in `refresh_tokens`, revoked on use/logout/
  password change.
- RBAC: `users → user_roles → roles → role_permissions → permissions`.
  Roles seeded: USER, SELLER, MERCHANT, RESTAURANT, DELIVERY_PARTNER, DRIVER,
  BUSINESS, DEVELOPER, CREATOR, ADMIN, SUPER_ADMIN.

## Data architecture

Normalized schema per domain — see `docs/DATABASE.md` and
`database/migrations/`. Soft deletes (`deleted_at`) where appropriate;
`created_at`/`updated_at` timestamps throughout; audit via `audit_logs`.

## Media

`media_files` metadata in Oracle; binaries on local disk under
`apps/backend/storage/media` (configurable via `MEDIA_STORAGE_DIR`).
MIME allowlist + 100 MB cap + SHA-256 checksum + owner ACL.
Swap the storage dir for S3-compatible object storage later without schema changes.

## Bangladesh-first

- Phone validation: `+8801[3-9]XXXXXXXX`
- Locale `bn`/`en`, timezone `Asia/Dhaka`, currency BDT (`*_bdt` columns)
- `districts`/`upazilas` reference tables for local addresses
- Mobile-first responsive UI, low-bandwidth friendly

## Real-time flows

Chat messages, typing indicators, read receipts, presence, notifications —
all over Socket.IO with DB-backed membership checks at join time.
