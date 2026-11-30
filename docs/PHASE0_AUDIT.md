# NexBD — PHASE 0 Complete Project Audit

Date: audit of current working tree. Statuses use the roadmap legend:
Implemented / Incomplete / Buggy / Partial (exists under another name) / Missing / Blocked-by-External.

This document is the Phase-0 gate for the Super-App roadmap. It does NOT change code.
It maps every requested module (A–O) onto what already exists so nothing is duplicated.

---

## 1. Platform inventory (verified)

| Layer | Reality |
|---|---|
| Repo | npm-workspaces monorepo: `apps/backend` (NestJS 11), `apps/web` (Next.js 15 App Router), `apps/mobile` (Flutter skeleton, SDK absent), `packages/shared` (TS types), `database/` (16 migrations, ~117 tables) |
| DB | Oracle 12c, schema `NEXBD`, additive-only migrations, sequences, soft deletes, `audit_logs`, `districts`/`upazilas` reference data |
| Auth | Phone+OTP (dev provider), email, JWT access+refresh rotation, RBAC (11 seeded roles), TOTP 2FA, device/session management, login history, deactivation, deletion requests |
| Realtime | Socket.IO `/realtime`, JWT-authed, presence/typing/read/message events, membership-checked rooms |
| Media | `media_files` metadata in Oracle, binaries on disk, MIME allowlist, 100 MB cap, SHA-256, owner ACL, HMAC-signed URLs |
| Notifications | In-app notification center, unread counts, per-category prefs, WS delivery |
| Admin | Stats, user/seller management, reports, moderation queue, fraud tab, system config, audit logs |
| Support | Tickets + replies + FAQ (public read, admin CRUD) |
| Settings | `user_settings` + `notification_preferences`, bn/en locale fields |
| Tests | `e2e.mjs` 98/98, Jest 63/63, Playwright suites (chat, profile, perf, UI audits) — per FEATURE_TRACKING.md; profile specs added since |
| Feature registry | `docs/FEATURE_TRACKING.md` (507 lines) already tracks ~350 granular features — **this is the Master Feature Registry; extend it, don't fork it** |

## 2. Module-by-module classification (Roadmap A–O)

### MODULE A — Marketplace 2.0 → `commerce` module: PARTIAL / UPGRADE, do not rebuild

| Requested | Status | Existing asset |
|---|---|---|
| Browse/categories/search/filters | Implemented | `product_categories`, `products`, `GET /products/search` |
| Cart/checkout/orders/history | Implemented (single-seller) | cart + orders tables, `/market` UI, TESTED |
| Seller accounts/verification | Implemented | `sellers` PENDING→ACTIVE admin approval |
| Reviews/ratings | Implemented | reviews endpoints + UI in product modal |
| Coupons | Partial | `coupons` table + checkout field; admin CRUD + campaign engine missing |
| Wishlists | Partial | endpoints exist; UI pending |
| Variants/inventory | Partial | `product_variants` CRUD; seller UI pending; no reservation on checkout |
| Order tracking/returns/refunds | Partial | `/orders/:id/tracking`, returns table, payment refunds; live map + return workflow UI thin |
| Buyer-seller chat | Partial | PRODUCT/ORDER message refTypes exist; dedicated thread UI thin |
| Storefronts | Missing | needs seller page + slug + theme-lite |
| Live shopping / auctions / flash sales | Missing | needs realtime auction engine on existing Socket.IO + new tables |
| Multi-vendor orders | Missing | orders are single-seller; needs order groups/split shipments |
| Delivery integration | Missing | `deliveries` table exists (food); no courier aggregator |
| Fraud detection | Partial | admin Fraud tab exists (invalid callbacks etc.); no ML/rules engine |
| Seller disputes | Missing | reuse support tickets with ORDER refType or dedicated disputes table |

### MODULE B — Health → MISSING entirely

- Name collision warning: existing `health` module = API liveness probe only.
- Nothing exists: no doctors, appointments, records, prescriptions, pharmacy.
- Build new `healthcare` module. Privacy-first: records private by default, consent table, audit-log every access.
- External deps: telemedicine video (provider), e-prescription legality review, pharmacy licensing.

### MODULE C — Education → MISSING entirely

- No courses/enrollments/lessons/quizzes-for-credit exist (chat polls/quizzes are messaging features — do not reuse as LMS).
- Live classes need streaming provider (same blocker as entertainment live).
- Certificates need verification design.

### MODULE D — Travel & Logistics → PARTIAL

| Requested | Status |
|---|---|
| Ride booking/tracking/fare/driver | Implemented (rides module; live map UI thin) |
| Bus/train/flight tickets | Missing + BLOCKED (authorized aggregators required; do not fake confirmations) |
| Hotels/tours/itinerary | Missing |
| Courier/parcel/tracking | Missing (no courier API) |

### MODULE E — Daily Services → PARTIAL

- Food ordering exists (restaurants, menus, orders, restaurant dashboard) — reuse order/payment/delivery patterns.
- Utility bills (electricity/gas/water/internet/mobile recharge): MISSING, BLOCKED on payment/biller integrations.
- Home services (rentals, electrician/plumber/etc.): MISSING; bookings can reuse a generic `bookings` pattern.

### MODULE F — AI Assistant → MISSING + BLOCKED (no LLM key in env)

- No AI module exists. `.env` has no provider key.
- Roadmap allows: build `AiGateway` module with provider adapter + honest "not configured" state, rate limits, usage metering. Do NOT fake responses.
- Translation/voice/image/document features all depend on this.

### MODULE G — Entertainment → PARTIAL

- Social posts/stories/reactions/comments exist (`social` + `/moments`).
- Short video: `msg_type=VIDEO` + `/video` page exists but honest-blocked for feed/streaming; needs dedicated vertical feed + transcoding.
- Live streaming: BLOCKED (provider).
- Podcasts/music: MISSING; copyright constraints noted.
- Creator monetization: MISSING; payout needs payment-provider disbursement rails.

### MODULE H — Finance → PARTIAL (strong base)

- Wallet: balance, bcrypt PIN, daily limit, P2P send/receive, topup/withdraw — all SANDBOX.
- Payments: provider adapters (bKash/Nagad/Rocket/bank) with HMAC callback verification, replay dedup, idempotency keys, refunds. Live = BLOCKED on credentials.
- Missing: atomic ledger hardening review, expense/income tracking, budgets, savings goals, merchant payment flows, reconciliation jobs.
- Critical: never invent balances; keep sandbox labels until live providers authorized.

### MODULE I — Community → PARTIAL

- Groups/community channels exist (conversation types GROUP/COMMUNITY, roles, approvals, invites).
- Missing: geographic hierarchy communities (division/district/upazila — reference tables already exist), blood donors, lost & found, emergency notices, volunteer/campaign entities, dedicated moderation dashboard for community content.
- Privacy: reuse `user_privacy` + location-visibility patterns; never expose addresses/phones publicly.

### MODULE J — Digital Identity → MOSTLY IMPLEMENTED

- Exists: verification badges/request flow, profile QR, share links, `/u/[username]`, devices, sessions, login history, 2FA, privacy controls, albums, featured items, temp avatar.
- Missing: secure document vault (new `documents` table + media purpose + access audit), account recovery beyond phone OTP, suspicious-login detection rules.
- Do not imply government ID verification.

### MODULE K — Business Suite → PARTIAL (biggest expansion area)

- Exists: business profiles, verification, ads, analytics (partial), staff endpoints, business QR, business chat settings (auto-reply, away, quick replies, agents, assignments, labels).
- Missing: POS, invoices, inventory/stock, purchase/sales records, P&L reports, employee roles UI, branch management, supplier management.
- Consolidation rule: Business Suite must reuse `products`/`orders`/`wallet` ledgers — no parallel inventory or payment tables.

### MODULE L — Family → MISSING

- `contact_groups` exists but is not a family system. New `family` module: invitation-based groups, shared calendar/lists, revocable membership. No location tracking.

### MODULE M — Emergency → MISSING

- New `emergency` module: contact directory, hospital/blood-donor discovery (can share healthcare directory tables later), verified-vs-community labels, graceful offline states. Never claim dispatch without integration.

### MODULE N — Developer Platform → PARTIAL

- Exists: miniapps directory, install, reviews, analytics, developer registration/review.
- Missing: API keys, OAuth apps, webhooks (signing/verification/retry), scoped tokens, usage quotas, SDK docs, test environment. Reuse RBAC permission codes for scopes.

### MODULE O — Rewards → PARTIAL

- Exists: coupons, promotions (partial), admin fraud tab.
- Missing: points ledger, referral engine, merchant loyalty, cashback, expiry, reward dashboard. Must be auditable ledger like wallet; NOT cash.

## 3. Shared capabilities — exist vs missing

| Capability | Status |
|---|---|
| Unified identity/auth/RBAC | Implemented |
| Notifications | Implemented (in-app); push BLOCKED |
| Media service | Implemented (signed URLs, ACL) |
| Messaging | Implemented (advanced) |
| Search | Partial — user search, chat search, product search; NO global cross-module search |
| Wallet/payments | Implemented (sandbox) |
| Order management | Partial — food + commerce orders separate; no unified order service |
| Booking | Missing as shared service (rides/food have own flows) |
| Reviews/ratings | Partial — products, miniapps, rides; no shared review service |
| Location/discovery | Partial — haversine, districts/upazilas; no maps provider |
| Audit/activity | Implemented (`audit_logs`) — extend to health/finance/docs |
| AI gateway | Missing (blocked on key) |
| Moderation/reporting | Implemented (reports + admin queue) — extend to new modules |
| i18n bn/en | Partial — locale fields exist; no string catalogs |
| Accessibility | Partial — settings flags stored; CSS wiring partial |
| Data export / account deletion | Partial — deletion request exists; no GDPR-style export |
| Feature flags | Missing (`system_config` could host simple flags) |
| Backup/recovery | Missing |

## 4. Duplicate / consolidation risks

1. `health` module name = API health. New healthcare module MUST be named `healthcare` (or `clinic`) to avoid collision.
2. Orders exist in commerce, food, rides — introduce shared order-status vocabulary, not a forced merge; a thin `orders` facade can come in Phase 11.
3. `business` (ads/profiles) vs `commerce` sellers vs future Business Suite — consolidate under one seller/business identity; Business Suite extends `sellers`, never creates a second seller table.
4. `miniapps` vs Developer Platform — miniapps = app directory; developer platform = API keys/OAuth/webhooks. Keep separate modules, share developer identity.
5. Chat polls/quizzes ≠ education quizzes — different domains, no reuse.
6. Wallet topup is sandbox; utility payments must ride the same payment-initiation pipeline, not a parallel one.

## 5. External dependency register (all currently BLOCKED for live)

SMS gateway (OTP), live payment credentials (bKash/Nagad/Rocket/bank), maps/geocoding, FCM/APNs push, LLM provider, streaming provider (live video), WebRTC SFU (calls), ticketing aggregators (bus/train/flight), courier APIs, telemedicine provider, Flutter SDK.

Policy: build adapter + sandbox + honest "configuration required" UI. Never fake confirmations.

## 6. Security findings (from audit)

- Good: parameterized SQL everywhere, JWT rotation, OTP hashing+TTL+attempt caps, auth rate limits, RBAC guards, signed media URLs, payment HMAC+replay dedup+idempotency, audit logs, soft deletes.
- Gaps to address in later phases: no global search endpoint authZ review needed per-module; no E2E encryption (correctly not claimed); chat backup/export encryption undecided; document vault needs field-level encryption decision; suspicious-login detection absent; data-export endpoint absent.
- Watch: `OTP_DEV_MODE` must never be true in production; `PAYMENT_CALLBACK_SECRET` fallback to JWT secret should be hardened.

## 7. Performance findings

- Prior optimization phase done (per last todo): bundle, Oracle queries, caching, pagination on feeds/chat.
- Forward risks: marketplace browse needs indexed search + pagination; video feed needs transcoding/CDN strategy; audit_logs will grow — partition/archive plan needed; global search needs dedicated index strategy (Oracle Text or app-level).

## 8. Implementation plan (aligned to mandated phases)

- **Phase 1 — Finish existing**: close PARTIAL items in FEATURE_TRACKING (wishlist UI, variants UI, returns workflow, food reviews/scheduled UI, ride rating UI, business staff/QR UI, coupons admin, chat gaps like clear-all, contact sync UI, mention autocomplete, media gallery panel).
- **Phase 2 — Social ecosystem**: mentions backend, hashtag entities, story highlights polish, creator analytics, short-video feed groundwork (schema + upload pipeline), community location layers.
- **Phase 3 — Payments/Wallet**: ledger hardening, reconciliation job, expense/budget features, provider adapter completion, webhook retry, refund edge cases. Sandbox only until credentials.
- **Phase 4 — Marketplace 2.0**: storefronts, multi-vendor orders, flash sales, coupons engine, auctions (realtime), live shopping (provider-dependent parts flagged), disputes, delivery abstraction.
- **Phase 5 — Health + Education**: `healthcare` and `education` modules, consent + audit, booking reuse, provider verification flows.
- **Phase 6 — Travel + Daily services**: booking service extraction, courier abstraction, utility-bill adapters (blocked items flagged), home-services marketplace.
- **Phase 7 — AI + Entertainment**: AiGateway (adapter, metering, honest-unavailable), video pipeline, podcast entities, creator monetization ledger.
- **Phase 8 — Community + Identity**: geographic communities, blood/lost-found/volunteers, document vault, recovery + anomaly detection.
- **Phase 9 — Business Suite + Family + Emergency**: POS/inventory/invoices/roles/branches reusing commerce+wallet; family module; emergency directory.
- **Phase 10 — Developer Platform + Rewards**: API keys/OAuth/webhooks/scopes/quotas; rewards ledger, referrals, merchant loyalty.
- **Phase 11 — Integration audit**: unified order view, global search, cross-module deep links, duplicate-system sweep.
- **Phase 12 — Production readiness**: only with explicit approval; not authorized now.

## 9. Phase-0 exit criteria

- [x] Full inventory done (this doc + FEATURE_TRACKING.md)
- [x] Duplicate map produced (§4)
- [x] Dependency map produced (§5, §8)
- [ ] User approval of phase order before Phase 1 implementation begins
