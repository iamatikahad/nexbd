# Testing

## Verified results — 2026-11-16 (real runs against Oracle 12c `MNC`)

Environment: Node v24.22.2, `oracledb` 6.10.0 Thin mode, NestJS backend on
`localhost:4000`, Next.js web on `localhost:3000`, schema `NEXBD`.

| Check | Result |
|---|---|
| `GET /api/health` → `database.ok` | PASS (`latencyMs` ~7–74 ms) |
| Migrations 001–008 applied + seed | PASS |
| Phone register → devOtp → verify-otp → JWT pair | PASS |
| Login, refresh-token rotation, old-token rejection, logout | PASS |
| `GET/PUT /users/me`, search, privacy, devices, login-history | PASS |
| Friend request → pending → accept → friend list | PASS |
| Direct conversation create, send/read message, mark-read, reaction | PASS |
| Post create/like/comment/feed/follow/trending/story | PASS |
| Seller register → admin approve → product → activate → search | PASS |
| Cart add → checkout → order created | PASS |
| Payment providers → initiate (BKASH sandbox) → sandbox-confirm → history | PASS |
| Restaurant register → menu → admin approve → food order (server-priced) | PASS |
| Ride fare estimate → ride request → my rides | PASS |
| Business register, mini-apps list, media upload (PNG→disk+Oracle) | PASS |
| Admin stats/users/pending/approve/audit-logs; non-admin denied (403) | PASS |
| Media ACL: anon unsigned→401, signed URL→200, tampered sig→401, expired sig→401, non-owner→404 | PASS (integration spec) |
| CORS: `localhost:3000` allowed, `evil.example.com` denied (no ACAO header) | PASS (live curl) |
| Payment callback: bad sig→400, valid HMAC→404 unknown payment, tampered payload→400 | PASS (live curl + integration) |
| Payment callback lifecycle: SUCCESS→PAID, replay→`duplicate:true`, FAILED-after-PAID stays PAID, amount/providerRef mismatch→400 | PASS (integration spec) |
| OTP negatives: wrong code→400 ×5 then correct code locked out→400 | PASS (integration spec) |

**E2E script:** `node scripts/e2e.mjs` — **98/98 checks passing** (re-run 2026-11-16
after the advanced-chat milestone). New coverage includes: conversation prefs
(pin/archive/mute/favorite/wallpaper/notify-mode), drafts, scheduled messages,
polls + quiz voting, threads, read/delivery receipts, cross-chat search,
conversation media/files/links, group invite links + join + approval workflow,
member roles/search, announcements, call lifecycle (start/answer/signal/end/
history), business chat settings, encryption device register/list/peer lookup/
key-package upload+fetch, profile-full GET/PUT, public profile privacy, folders
create/list/delete.

Bugs found & fixed during the advanced-chat verification round:
- Oracle lowercases all result keys → every camelCase alias access in
  `chat-advanced.service.ts` / `users.service.ts` normalized (or outputs mapped).
- Reserved/invalid bind names → ORA-01745: `:uid`, `:rid`, `:exp`, `:role`,
  `:from`, `:by` renamed to safe binds.
- `follows` has `followee_id`/`follower_id` and no `deleted_at` → socialCounts fixed.
- `getPublicProfile` `allowed()` was sync but called async `areFriends` →
  FRIENDS-level visibility always passed; now awaited.
- Media ACL whitelisted exact `PROFILE` purpose but uploads use `PROFILE_PHOTO`
  → `purpose.startsWith('PROFILE')`.
- `ValidationPipe({whitelist:true})` stripped undecorated DTO fields
  (`sendAt`, `silent`, boolean prefs, `autoReplyEnabled`, `requireApproval`)
  → `@IsBoolean`/`@IsDateString`/`@IsString` decorators added.
- `startCall` never inserted the caller into `call_participants` → signal relay
  to caller failed; caller now inserted with `joined_at`.
- `uq_chat_folders(user_id,name)` counts soft-deleted rows → `createFolder`
  reactivates a deleted same-name folder instead of ORA-00001; duplicate active
  names now 409.

Bugs found & fixed during verification: Oracle uppercase column names
(normalized in `OracleService`), CLOB Lob objects (global `fetchAsString`),
scalar OUT binds wrapped in arrays, reserved-word bind names
(`:desc`,`:order`,`:uid`,`:role`,`:size`,`:comment`,`:mid`),
missing `@IsOptional()` on DTO fields, JWT guard missing secret, invalid
`fetchInfo`/`fetchAsString` execute options for driver v6,
`RealtimeGateway.handleDisconnect` crash during pool shutdown.

## Automated test status

### Jest — 63/63 passing (2026-11-16)

`cd apps/backend && npm test` — 6 suites:

| Suite | Tests | Coverage |
|---|---|---|
| `auth/dto/auth.dto.spec.ts` | unit | BD phone regex, register/login/OTP DTO validation, negatives |
| `auth/otp.service.spec.ts` | 10 | OTP verify: no record, expired, max attempts, wrong/correct OTP; dev-mode hash; **production guards** (dev-mode throw, fail-closed without SMS gateway, mocked SMS delivery) |
| `common/guards/jwt-auth.guard.spec.ts` | unit | Public bypass, missing/malformed token, refresh-type rejection, suspended user, roles |
| `common/response.interceptor.spec.ts` | unit | Success envelope, null data |
| `rides/rides.service.spec.ts` | unit | Fare estimation math |
| `integration/api.integration.spec.ts` | 19 | API + WS integration, real Oracle |

### API + WebSocket integration — `src/integration/api.integration.spec.ts` — 19/19 passing

Boots the full NestJS app on port 4399 against real Oracle; creates throwaway
users per run (unique phone numbers).

API (supertest):
- health → `database.ok`
- register rejects bad phone format and short password (400)
- login rejects wrong password (401)
- `/users/me` requires auth (401 anon, 200 with token, correct user id)
- malformed bearer token → 401
- media: signed URL mint (owner) → anonymous fetch 200; tampered sig→401; expired sig→401; unsigned anon→401; non-owner signed-content→404
- chat: non-member cannot read another user's conversation messages
- OTP: wrong code→400, 5 wrong attempts lock out the correct code→400
- payment callback: bad signature→400; valid HMAC→404 (unknown payment); full lifecycle — SUCCESS→PAID, identical replay→`duplicate:true`, FAILED-after-PAID stays PAID, amount mismatch→400, providerRef mismatch→400, rejected payments stay INITIATED
- admin stats denied for non-admin (401/403)

WebSocket (socket.io-client, real `/realtime` namespace):
- `message:new` delivered to conversation members
- `message:read` emitted with `userId` + `upToMessageId`
- `typing` relayed within conversation
- **non-member socket does NOT receive `message:new`** (regression test for the new `conversation:join` membership check)
- `ping`/`pong`
- invalid token → disconnected

### Playwright browser tests — 34/34 passing (2026-11-16)

`cd apps/web && npm run test:e2e` — Chromium headless against `localhost:3000` + real API + real Oracle.

`e2e/helpers.ts` caches login tokens on disk (10 min TTL) so the suite stays under the
`/auth/login` rate limit; `e2e/.token-cache.json` is gitignored test state.

`cd apps/web && npm run test:e2e` — Chromium headless against `localhost:3000` + real API + real Oracle.

`e2e/app.spec.ts` (17):
| Test | Result |
|---|---|
| Login page renders | PASS |
| Wrong password rejected (error shown, stays on /login) | PASS |
| Successful UI login → dashboard | PASS |
| Dashboard, chat, moments, market, payments, admin pages load with real data | PASS (6 tests) |
| Friends page shows friend-code QR card | PASS |
| Wallet, notifications, support, settings, miniapps pages load | PASS (5 tests) |
| Non-admin user denied admin stats (API-level check in page context) | PASS |
| Unauthenticated visit to /dashboard redirects to /login | PASS |

`e2e/chat-actions.spec.ts` (9) — real UI actions verified against Oracle rows:
| Test | DB/UI verification |
|---|---|
| Reply | `reply_to_id` set; quoted context rendered |
| Edit | content updated + `is_edited=1` in `messages` |
| Forward | copy appears in target conversation with `forwarded_from_id` |
| Recall | `deleted_for_everyone` flag set |
| Pin/unpin | pinned state toggles; pinned-messages panel updates |
| Delete-for-me | row written to `message_deletions` |
| Favorite | row written to `favorite_messages` |
| Reaction | row written to `message_reactions` |
| Message search | query filters results; non-matching query yields none |

`e2e/chat-advanced-ui.spec.ts` (8) — new advanced chat/profile/business UI:
| Test | Coverage |
|---|---|
| Chat sidebar | filters, folders, global search render and function |
| Attach menu | all composer actions incl. honest-unavailable GIF/sticker states |
| Emoji picker | opens and inserts emoji into composer |
| Details panel | calls, scheduled messages, security tabs |
| AI assistant | honest unavailable-provider states |
| Chat lock | PIN set + unlock prompt on reopen |
| Profile UI | cover upload, social links, featured items, profile QR, completion % |
| Business chat | chat & inbox tab for business owner |

Note: an earlier run showed stale-chunk "Loading…" hangs — caused by `next start`
serving a build older than `.next`; resolved by restarting the web server after
rebuild. Always restart `next start` after `npm run build`.

### Design system & layout audit (2026-11-16)

Full visual overhaul landed: `docs/DESIGN_SYSTEM.md` documents tokens, components
and primitives. A Playwright layout audit visited all 18 app routes at 1280px and
390px viewports — **zero pages with horizontal overflow** and zero pageerrors.
Mobile chat uses a list↔conversation switch; Market/Food sidebars collapse to one
column; dark + auto themes are live via Settings → Theme.

### E2E — `node scripts/e2e.mjs` — 48/48 passing

Full live-API suite (see table above).

### Still pending

- DB-layer constraint/sequence integrity tests
- Payment duplicate-transaction race test (idempotency + replay dedup verified; not under concurrency)
- Load testing
- Jest worker teardown warning: suite passes but a worker is force-exited (open handle — likely Oracle pool timer in integration spec); tracked, not blocking

## Manual verification checklist (run after DB is up)

1. `GET /api/health` → `database.ok = true`
2. Register phone → receive `devOtp` → verify → tokens issued
3. Login → `GET /users/me` returns profile
4. Two users: friend request → accept → direct chat → send/receive message (WS `message:new`)
5. Create post → feed shows it → like/comment/save; Follow button toggles
6. Friends page: QR friend code renders; add-by-ID sends request
7. Register seller (admin approves) → create product → add to cart → checkout → order PENDING
8. Initiate SANDBOX payment → `sandbox-confirm` → order becomes CONFIRMED
9. Media: upload image → owner sees it; second user gets 404
10. Admin: list users, resolve report, review pending seller

## Payment testing

All providers are sandbox adapters — verify idempotency (same `idempotencyKey`
returns same payment), HMAC signature rejection on bad/tampered callbacks
(verified), and that clients cannot mark payments PAID except via the payer's
own `sandbox-confirm` on an INITIATED payment or a valid provider callback.
