# NexBD Security Audit

Local-development security review. Scope: backend API, auth, payments, media, admin, frontend, realtime. Date: 2026-11-15 (updated 2026-11-16 after hardening milestone).

## Verified controls (tested)

| Area | Control | Status |
|---|---|---|
| Passwords | bcryptjs hash (cost 10); never stored/returned plaintext | VERIFIED |
| OTP | SHA-256 hashed at rest, expiry (OTP_TTL_SECONDS), max attempts (OTP_MAX_ATTEMPTS), single-use, prior codes invalidated. `OTP_DEV_MODE` throws if `NODE_ENV=production`; non-dev mode without `SMS_GATEWAY_URL`+`SMS_GATEWAY_API_KEY` fails closed | VERIFIED (unit + integration: wrong code 400, 5-attempt lockout) |
| OTP rate limit | `@Throttle` 10/min on register/verify-otp; login 20/min; refresh 60/min; global 300/min | VERIFIED (429 observed) |
| JWT | Access/refresh secrets are now **random 48-byte hex values in `.env`** (not committed; `.env.example` has empty placeholders). Access token verified with `JWT_ACCESS_SECRET`; `type` claim checked (refresh tokens rejected on API routes); refresh tokens rotated + revoked on use/logout/password change | VERIFIED |
| Startup secret check | `main.ts` refuses to boot when `NODE_ENV=production` and JWT secrets are missing, <32 chars, or match known-weak patterns; also refuses `OTP_DEV_MODE=true` and missing/weak `SMS_GATEWAY_URL`/`SMS_GATEWAY_API_KEY` | IMPLEMENTED (dev mode unaffected) |
| CORS | Explicit allowlist via `CORS_ORIGINS` (default `http://localhost:3000`); non-browser clients (no Origin) allowed; disallowed origins get no `Access-Control-Allow-Origin` | VERIFIED (curl: localhost:3000 allowed, evil origin denied) |
| RBAC | Global `JwtAuthGuard` + `RolesGuard`; `@Roles('ADMIN','SUPER_ADMIN')` on admin controller; non-admin denied (E2E + integration + Playwright) | VERIFIED |
| Input validation | class-validator DTOs + global ValidationPipe (whitelist); Bangladesh phone regex; SQL always parameterized | VERIFIED |
| SQL injection | All queries use `:bind` params; dynamic identifiers only from server-side whitelists | VERIFIED by inspection |
| File upload | MIME whitelist, 100 MB cap, randomUUID filenames, SHA-256 checksum stored in Oracle | VERIFIED (E2E upload) |
| Media authorization | `GET /api/media/:id/content` accepts **HMAC-signed URLs only** (`?sig=`+`?exp=` bound to media id + expiry, `MEDIA_SIGNING_SECRET`, TTL `MEDIA_SIGNED_URL_TTL_SECONDS`=300s). `GET /api/media/:id/sign` (JWT) mints short-lived URLs. Tampered/expired/missing signatures rejected; unsigned requests require JWT + pass ACL (owner, admin, `is_public`, profile imagery, PUBLIC-post media, conversation-member attachments). Denied → 404 | VERIFIED (integration: anon unsigned→401, signed→200, tampered→401, expired→401, non-owner→404) |
| Payments | Server-side pricing; sandbox callbacks use HMAC-SHA256 keyed by `PAYMENT_CALLBACK_SECRET` with `timingSafeEqual`; invalid signatures rejected + logged. **Replay protection**: identical processed callback payloads deduplicated via `payment_callbacks`. **Field verification**: `amountBdt`/`currency`/`providerRef` in callback must match the stored payment or the callback is rejected (400). FAILED callbacks cannot flip a PAID payment (status guard). Idempotency keys prevent duplicate initiations | VERIFIED (integration: bad sig→400, valid HMAC→404 unknown, success→PAID, replay→duplicate:true, FAILED-after-PAID stays PAID, amount/ref mismatch→400) |
| Audit logging | Admin status/role changes write `audit_logs` rows; invalid payment callbacks logged | VERIFIED |
| HTTP hardening | helmet() (HSTS, nosniff, frame guard, CORP); media responses set `Cross-Origin-Resource-Policy: cross-origin` + `Referrer-Policy: no-referrer`; consistent error envelope | VERIFIED |
| Realtime auth | Socket.IO handshake requires valid access JWT (`type=access`); bad tokens disconnected; `conversation:join`/`typing` verify `conversation_members` membership; `handleDisconnect` cleanup guarded against pool shutdown | VERIFIED (integration spec incl. non-member leak regression) |
| Sensitive data | OTP plaintext only returned when `OTP_DEV_MODE=true` **and** `NODE_ENV!=production` (runtime throw otherwise); dev OTP also logged to backend console | DOCUMENTED RISK (dev only) |

## Findings & actions taken

1. **FIXED — Dev JWT secrets.** `.env` now holds random secrets; `.env.example` placeholders emptied; production boot guard added.
2. **FIXED — Open CORS.** `origin: true` replaced with `CORS_ORIGINS` allowlist.
3. **FIXED — Public media reads.** Endpoint no longer `@Public`; full ACL in `MediaService.canAccess` (post-media + conversation-membership checks). Frontend attaches `?access_token=` for `<img>` since headers can't be set on image loads.
4. **FIXED — Guessable payment signatures.** Deterministic `sandbox-sig-<sha256[:16]>` replaced with HMAC-SHA256 + `timingSafeEqual`.
5. **FIXED — Missing security headers/throttling** (earlier milestone): helmet + `@nestjs/throttler`.
6. **FIXED — `handleDisconnect` crash on pool shutdown** during app teardown (found by integration tests).
7. **FIXED — `?access_token=` media credential leak.** Replaced with HMAC-signed media URLs bound to media id + expiry; query-token support removed from the JWT guard. Signed URLs still appear in access logs but carry no reusable credential and expire in 300 s.
8. **FIXED — OTP dev mode in production.** `OtpService.generateAndSend` throws when `NODE_ENV=production` + `OTP_DEV_MODE=true`; `deliver()` now POSTs to a configurable SMS gateway (`SMS_GATEWAY_URL`/`SMS_GATEWAY_API_KEY`/`SMS_GATEWAY_SENDER_ID`) and fails closed when unconfigured outside dev mode; `main.ts` refuses production boot without SMS config.
9. **FIXED — Payment callback replay & field spoofing.** Duplicate processed payloads return `duplicate:true` without reprocessing; `amountBdt`/`currency`/`providerRef` mismatches rejected; FAILED callbacks can no longer overwrite PAID.
10. **FIXED — WS conversation-room leak.** `conversation:join`/`typing` now verify `conversation_members` (non-member regression test passes).
11. **FIXED (advanced chat) — Reserved bind names.** `:uid`, `:rid`, `:exp`, `:role`, `:from`, `:by` renamed across `chat-advanced.service.ts` and `users.service.ts` (ORA-01745).
12. **FIXED — Profile visibility bypass.** `getPublicProfile`'s `allowed()` called async `areFriends` synchronously, so FRIENDS-level fields were always returned; now awaited. Public-profile follow counts also queried nonexistent `follows.deleted_at`/`following_id` (now `followee_id`, no deleted_at).
13. **FIXED — Profile media ACL gap.** Uploads use purpose `PROFILE_PHOTO` but `canAccess` whitelisted only exact `PROFILE`; now `purpose.startsWith('PROFILE')` so avatars/covers are visible to authenticated users (still JWT-gated + signed URLs for `<img>`).
14. **FIXED — DTO whitelist stripping.** `ValidationPipe({whitelist:true})` silently dropped undecorated fields (`sendAt`, `silent`, boolean prefs, `autoReplyEnabled`, `requireApproval`); validators added.
15. **NOTE — Encryption is foundation-only.** `encryption_devices` + `conversation_key_packages` store public keys and *wrapped* key material; the server never sees private keys or plaintext. **No message body is actually E2E-encrypted** — conversations must not be labeled E2EE until a reviewed protocol (e.g. Signal/X3DH+Double Ratchet) is implemented client-side and tested.
16. **NOTE — Call layer is signaling-only.** `calls`/`call_participants` persist RINGING/ACTIVE/COMPLETED state and relay SDP/ICE via `call:signal` events with membership + participation checks; no WebRTC peer connection, media, or recording exists yet.

## Known risks / not yet production-ready

- **Signed media URLs are bearer credentials** — anyone holding a valid `sig`+`exp` within the 300 s TTL can fetch the file. TTL is short and URLs are not logged by the app, but proxy/server access logs may still capture them. `MEDIA_SIGNING_SECRET` must be rotated like other secrets.
- **OTP dev mode** returns OTP in API responses when `OTP_DEV_MODE=true` — hard-blocked in production at runtime and at startup, but a real licensed SMS gateway account is still required for live OTP.
- **Payment providers are sandbox adapters** — live bKash/Nagad/Rocket/Bank need commercial credentials and official webhook verification; the generic JSON SMS/payment callback verification is HMAC-based, not provider-official.
- **No E2E encryption** is claimed or implemented; chat messages are stored plaintext in Oracle. The device/key-package registry (migration 006) is scaffolding for a future reviewed protocol — it does not encrypt anything today.
- **Account deletion** is an admin-reviewed request queue, not instant/self-service.
- **`forbidNonWhitelisted: false`** — extra body fields are stripped, not rejected.
- npm audit: ~11 dev-dependency vulnerabilities (mostly low/moderate) — review before production.

## Recommended pre-production checklist

- [ ] Move secrets to a secrets manager; rotate on any suspected exposure
- [x] Replace query-token media auth with signed URLs — DONE (`/media/:id/sign` + HMAC `sig`/`exp`, 300 s TTL)
- [ ] Disable OTP_DEV_MODE; integrate licensed SMS gateway (adapter exists; needs provider account)
- [ ] Replace sandbox payment adapters with authorized provider integrations + official webhook verification
- [x] Enforce conversation membership on `conversation:join` — DONE + regression-tested
- [ ] Enable DB audit / connection encryption for production Oracle
- [ ] Load-test rate limits and tune thresholds
