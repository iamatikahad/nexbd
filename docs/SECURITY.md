# Security

## Authentication

- Passwords: bcrypt (cost 10), never logged or returned
- OTP: 6-digit, SHA-256 hashed at rest, 5-min TTL, max 5 attempts, single-use,
  previous codes invalidated on new request; rate limiting TODO per-phone
- Access tokens: JWT, 15-min TTL; refresh tokens: 7-day, **rotating** — old token
  revoked on every refresh; stored as SHA-256 hash only
- Session/device management: `user_devices`, `login_history` tables + APIs
- Account deletion: request → admin review workflow (`account_deletion_requests`)

## Authorization

- Global `JwtAuthGuard` + `RolesGuard`; `@Public()` for open endpoints only
- Every protected route verifies resource ownership in service layer
  (conversation membership, post authorship, seller/restaurant ownership, etc.)
- Admin routes additionally gated by `@Roles('ADMIN','SUPER_ADMIN')`
- Private messages are **not** readable by admins — membership-checked only

## Injection / XSS

- All SQL parameterized via `oracledb` named binds — no string concatenation
  of user input into SQL (identifier whitelists used where unavoidable)
- Web: React escapes output by default; no `dangerouslySetInnerHTML`
- File uploads: MIME allowlist, extension sanitization, random stored names,
  size cap, owner-only access for non-public media

## Payments

- **No wallet, no stored value, no P2P money transfer** — by design
- All providers in sandbox until licensed agreements (bKash/Nagad/Rocket/Bank)
- Idempotency keys prevent duplicate charges; callbacks signature-verified;
  payment status only trusted from verified server-side callbacks —
  frontend success alone never marks an order paid
- No raw card data stored anywhere

## Secrets

- `.env` for all credentials (gitignored); `.env.example` has placeholders
- JWT secrets must be rotated before any deployment
- OTPs and tokens never written to logs

## Known gaps (honest list)

- Rate limiting middleware not yet implemented (OTP/login brute-force)
- No E2E encryption on messages — do not claim it
- SMS gateway adapter stubbed (dev OTP mode)
- CSRF: API is Bearer-token based (no cookies) → CSRF risk low; revisit if cookies added
