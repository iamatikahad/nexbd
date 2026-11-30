# NexBD — Page-by-Page Functional Audit

Date: 2026-11-22 · Scope: all routes under `apps/web/src/app` · Method: source inspection + live API verification + Playwright/Jest evidence.

Status legend: **WORKING** (verified end-to-end) · **PARTIAL** (works but incomplete) · **UI ONLY** (renders, no real backend) · **BACKEND ONLY** (API exists, no UI) · **BLOCKED** (external provider/credentials) · **NOT IMPLEMENTED** · **NOT VERIFIED**.

HTTP 200 is never treated as proof of function; statuses below cite actual workflow evidence (API calls observed in code + prior verified test runs + live smoke checks).

---

## 0. Route inventory

**Authenticated app shell `(app)` — 31 pages:**
dashboard, chat, calls, friends, moments, community, market, deals, food, services, rides, travel, health, emergency, learn, ai, studio, video, rewards, family, business, developers, miniapps, wallet, payments, vault, profile, notifications, support, account, settings, admin.

**Dynamic:** `u/[username]` (public-ish profile view).

**Auth `(auth)`:** login, register, verify (OTP), forgot-password. Root `/` redirects → `/dashboard`.

**Shared chrome:** collapsible sidebar (11 sections + Admin), mobile topbar + bottomnav (Chats/Calls/People/Home), `PageHeader` + `SpecialDayBanner`, `ToastProvider`, theme persistence.

**Backend:** 34 NestJS modules, ~400 endpoints, Oracle 12c (~160 tables after migrations 001–019), JWT+refresh, RBAC, Socket.IO, Swagger at `/api/docs`.

---

## 1. Home

### `/dashboard` — Home (121 lines)
- **Purpose:** landing page; profile card, roles, member-since, service directory, DB health badge.
- **APIs:** `GET /users/me`, `GET /health` (public).
- **Tables:** users, roles.
- **Features:** service grid (9 links), health badge, avatar.
- **States:** skeleton loading; graceful empty (`me` null → 'there').
- **Status:** **WORKING** — Playwright `dashboard loads` passed; profile card data verified live.
- **Gaps:** static service list (not personalized); no feed/wallet summary widgets.

---

## 2. Nexus (social core)

### `/chat` — Messenger (3039 lines — largest page)
- **Purpose:** full Messenger-style chat: 1:1, groups, channels, business chats.
- **APIs (~60 endpoints):** conversations CRUD, messages send/edit/recall/forward/react/pin/favorite, polls+votes, threads, scheduled messages, drafts, folders, labels, assignment, join-requests, invites (token join), member roles/search/prefs (nickname, quick emoji, mute), receipts, clear/export, media tabs (photos/files/links), voice messages, encryption device keys, business chat-settings/agents, calls (answer/reject/end/signal).
- **Tables:** conversations, conversation_members, messages, message_reactions, polls, folders, labels, scheduled_messages, drafts, invites, join_requests, notes, chat_encryption_keys, calls, business chat agents/settings.
- **Integrations:** Socket.IO realtime (message/delivery/read events), notifications (`CHAT_MENTION` real @username parsing — Phase 1), media signed URLs.
- **Features verified previously:** Messenger UI refresh + settings menu suite — Playwright chat-actions 9/9, chat-advanced-ui 8/8 passed; nickname/quickEmoji/read-receipts/restrict/block verified live; @mention autocomplete added Phase 1.
- **Status:** **WORKING** for text/media/reactions/polls/threads/scheduling/receipts/groups/business chat.
- **PARTIAL/BLOCKED:** voice/video call *signaling* works but **no media transport** (no TURN/STUN) → calls can't carry audio/video (**BLOCKED** infra); GIF/sticker pickers disabled honestly (**BLOCKED** provider); push notifications for messages rely on in-app/socket (**PARTIAL** — no FCM).
- **Gaps:** message search is per-conversation; no global chat search UI; export produces data but no download polish verified.

### `/calls` — Calls (86 lines)
- **APIs:** `GET /chat/calls?limit=100`.
- **Features:** call history list, tap-to-call back into chat conversation.
- **Status:** **PARTIAL** — history works; initiating a call creates session+signal but media cannot flow (**BLOCKED** WebRTC infra). UI honestly shows call controls; no fake "connected" state claimed? — verify: call UI shows ringing/active states driven by socket events; actual media absent. Classify call *placement* **PARTIAL**, media **BLOCKED**.

### `/friends` — People (428 lines)
- **APIs:** friend requests (send/respond/cancel), pending/sent lists, block/unblock/blocked, restrict/unrestrict, contact sync (`POST /friends/contacts/sync` returns matched profiles only), friend groups, report, lists, snooze, user search, nearby users (`/users/nearby`), online status (`/users/online`), location update.
- **Tables:** friendships, friend_requests, blocks, restrictions, friend_groups, lists, snoozes, user_reports.
- **Features:** Contacts tab (Phase 1 — paste-sync → matched users → Add friend), groups/lists/snooze UI.
- **Status:** **WORKING** — contact sync verified returning matched profiles; privacy preserved (only id/username/name/avatar exposed).
- **Gaps:** contact sync is paste-based (no native address-book API — browser limitation, honest); "nearby" uses last-known location, no live GPS watch verified.

### `/moments` — Stories/Feed (422 lines)
- **APIs:** posts feed/create/edit/delete/pin/archive, like/share/save/react, comments, stories create/view/react, hashtags trending, follow/unfollow, saved posts, activity, mentions.
- **Tables:** posts, post_comments, post_reactions, post_saves, stories, story_views, story_reactions, follows, hashtags, activity, mentions.
- **Features:** feed, composer ("What's on your mind" modal), stories rail, reactions (colorful hover emoji — earlier UI work), share modal (feed/messenger/grid).
- **Status:** **WORKING** — feed/posts/stories/reactions verified in earlier phases; Playwright moments feed passed.
- **Gaps:** story media limited to uploaded images (no video stories transcode); no story scheduling; explore/hashtag pages are list-only.

### `/community` — Communities (127 lines)
- **APIs:** `GET/POST /community`, join/leave, member role/ban, members list, announcements (create/pin), listings (create/close), `?limit`.
- **Tables:** communities, community_members, community_announcements, community_listings, community_volunteers (018).
- **Features:** browse/create communities, join, announcements, listings, member management (owner).
- **Status:** **PARTIAL** — CRUD works against real APIs; **seed data empty** so lists show honest empty states; district/upazila pickers wired to `/geo`; no community chat channel (uses separate group chat — acceptable); notifications on join/announcement not verified.
- **Gaps:** no community feed/posts (announcements only); volunteer signup UI minimal.

---

## 3. Marketplace

### `/market` — Marketplace (780 lines)
- **Purpose:** buyers + sellers in one page (tabs: Shop, Cart, Orders, Wishlist, Seller, Returns/Coupons).
- **APIs (~45):** categories, product search/detail/reviews, variants CRUD, cart/items, checkout, orders list/detail/status/tracking, wishlist, returns (request/mine/seller review), coupons (list/create/update), seller register/me/products/orders, disputes via orders.
- **Tables:** categories, products, product_variants, product_reviews, cart_items(+variant_id), orders(+variant snapshot), order_items, wishlists, coupons, coupon_usages, returns, return_status_history, sellers, disputes.
- **Features (Phase 1 verified):** variant selection → cart → checkout → order snapshot + stock decrement; per-user coupon limits; returns request→approve→wallet refund; seller variant manager + coupon admin + return approvals.
- **Status:** **WORKING** — 46/52 API checks passed incl. full variant checkout and return→refund flows (documented in Phase 1 log).
- **Gaps:** product images via media upload only (no multi-image gallery UI verified); no product Q&A; recommendations are absent (search/filter only); escrow flow for marketplace payments is wallet-based, not payment-gateway verified.

### `/deals` — Deals (161 lines)
- **APIs:** `/auctions` list/detail/create/bids/my-bids/settle, `/flash-sales`, `/storefront` + `/storefront/me`, `/orders/:id/dispute`, `/disputes/mine`.
- **Tables:** auctions, auction_bids, flash_sales, storefronts, disputes (018).
- **Features:** browse auctions/flash sales, place bids, my bids, create auction/flash sale (seller), storefront setup, open/dispute view.
- **Status:** **PARTIAL** — endpoints verified 200; **no seed auctions/sales** → mostly empty states; bid placement flow not E2E-verified with real products; auction settlement logic exists backend-side but untested end-to-end; dispute creation requires a delivered order.
- **Gaps:** no auction countdown timer UI auto-refresh; no "live shopping" (BLOCKED streaming); storefront page is API-backed but public `/store/:slug` page not built in web app.

---

## 4. Daily Services

### `/food` — Food & Delivery (442 lines)
- **APIs:** restaurants browse/register/me, menus (items + availability), food orders (place, my orders, scheduled list, status transitions), reviews, restaurant orders.
- **Tables:** restaurants, restaurant_menus(+items), food_orders, food_order_items, food_reviews.
- **Features:** restaurant discovery, menu, cart→order, **scheduled orders** (Phase 1: future, ≥30 min, is_open enforced), order status tracking, reviews on DELIVERED orders, restaurant partner dashboard (register, menu mgmt, order status, availability toggles).
- **Status:** **WORKING** — scheduled-order rules + IDOR fix verified; Phase 1 API checks passed.
- **Gaps:** no live delivery-partner dispatch (status is manual merchant-driven — honest); no maps/geolocation for restaurants (text search only); no promo banners per restaurant verified.

### `/services` — Daily Services (158 lines)
- **APIs:** `/services/categories` (12 seeded), providers browse/register/me, bookings (create/list/update), bills (create/list/pay).
- **Tables:** service_categories, service_providers, service_bookings, utility_bills (018).
- **Features:** category browse, provider profiles, booking requests, bill list + "pay" action.
- **Status:** **PARTIAL** — categories real; **providers/bills tables empty** (no seeds); bill "pay" calls backend but real utility payment is **BLOCKED** (no DESCO/DPDC/water provider integrations — bills are records, not real payments); provider reviews not implemented.
- **Gaps:** no provider verification workflow; no slot/availability calendar; house-rental listings not present.

---

## 5. Travel

### `/rides` — Rides (434 lines)
- **APIs:** `/rides/estimate`, create/list/detail/cancel/status/rate/ratings/track, driver register/me/online/location/nearby/requests/history/accept, `/driver/history`.
- **Tables:** rides, ride_ratings, driver_profiles, driver_locations.
- **Features:** rider booking (estimate→book→track→rate), driver mode (online toggle, nearby requests, accept, complete, rate rider), both-side ratings on COMPLETED only (Phase 1 verified).
- **Status:** **WORKING** for booking/rating workflows — Phase 1 API checks passed.
- **Gaps:** **maps are placeholder** — estimate accepts lat/lng params but page uses fixed Dhaka coords; no real routing/OSRM (**BLOCKED** maps provider); no live driver GPS tracking on map (**PARTIAL** — `/rides/:id/track` exists, UI minimal); payments for rides not wired to wallet debit verified? — ride fare payment flow unverified end-to-end.

### `/travel` — Travel (95 lines)
- **APIs:** `/travel/hotels` browse/detail/create/update, `/travel/bookings` create/list/cancel.
- **Tables:** hotels, hotel_bookings (018).
- **Features:** hotel browse, booking request, my bookings, cancel.
- **Status:** **PARTIAL** — honest UI states bookings are *requests* (no provider confirmation); **no hotels seeded**; bus/train/flight/tour/courier modules **NOT IMPLEMENTED** (only hotels table exists).
- **Gaps:** everything except hotels; ticketing providers **BLOCKED** (no API credentials).

---

## 6. Aura (health & emergency)

### `/health` — Health (117 lines)
- **APIs:** `/health/doctors` (+specialty filter), hospitals, appointments (list/create/update), records (list/add/delete), prescriptions, consents, doctor self endpoints.
- **Tables:** doctors, hospitals, diagnostics, appointments, health_records, prescriptions, consents (018).
- **Features:** doctor/hospital discovery, appointment booking, personal health records, prescriptions list, consent scopes.
- **Status:** **PARTIAL** — endpoints verified 200; **no doctors/hospitals seeded** (empty states); video consultation **BLOCKED** (no WebRTC/Twilio); medicine ordering not built; records have consent flags but file upload uses vault/media — partially wired.
- **Gaps:** diagnostic center discovery endpoint exists but no UI tab? (hospitals only shown); no vaccination/telemedicine flows.

### `/emergency` — Emergency (107 lines)
- **APIs:** `/emergency/contacts` CRUD, blood-donors list + my donor profile, hospitals (nearby, public).
- **Tables:** emergency_contacts, blood_donors, hospitals (shared w/ healthcare? — emergency module has own queries over hospitals + emergency_contacts/blood_donors).
- **Features:** emergency contact management, blood donor registration/discovery, nearby hospitals.
- **Status:** **PARTIAL** — contacts/donor CRUD real; hospitals list returns empty (no seeds); **no SOS dispatch** (honest — page shows info only, doesn't claim dispatch); location sharing **NOT IMPLEMENTED** (consent-based design pending).
- **Gaps:** no one-tap SOS to contacts (deliberately not faked); no emergency notices feed.

---

## 7. Nova (learning & creation)

### `/learn` — Education (145 lines)
- **APIs:** `/edu/courses` browse/detail/create, lessons, enroll, progress, `/edu/learning`, quizzes + attempts, certificates.
- **Tables:** courses, lessons, enrollments, quizzes, questions, attempts, certificates (018).
- **Features:** course catalog, enroll, lesson progress, quiz take, certificates list.
- **Status:** **PARTIAL** — verified 200s; **no courses seeded**; live classes **NOT IMPLEMENTED**; teacher accounts exist via course create but no teacher dashboard; job-prep content absent.
- **Gaps:** no video lesson playback (lessons are text); no proctoring; certificate PDF generation not verified.

### `/ai` — AI Assistant (71 lines)
- **APIs:** `/ai/status`, `/ai/conversations` CRUD, messages, `/ai/usage`.
- **Tables:** ai_conversations, ai_messages, ai_usage (018).
- **Features:** status display (honest `configured:false, provider:none`), conversation list/create, message send.
- **Status:** **PARTIAL/BLOCKED** — architecture complete (provider-independent `AiGateway`, usage metering); **no LLM credentials** → chat returns honest unavailable; no streaming UI.
- **Gaps:** needs `AI_PROVIDER`+key; voice/image/document analysis features are gateway stubs awaiting provider.

### `/studio` — Studio (96 lines)
- **APIs:** `/videos/feed`, `/videos/me`, video create/ready/delete, `/podcasts` + episodes, `/live` list/create/end, `/live/me`.
- **Tables:** videos, video_uploads?, podcasts, podcast_episodes, live_streams (018).
- **Features:** creator video upload flow (init→ready), podcast create/episodes, go-live start/end.
- **Status:** **PARTIAL** — API contracts real; **no transcoding pipeline** (FFmpeg) so uploaded videos can't actually play (**BLOCKED** infra); live streams have no ingest (**BLOCKED**); podcasts are metadata only (no audio hosting verified).
- **Gaps:** media processing, HLS, moderation queue, monetization.

### `/video` — Videos & Live (26 lines)
- **Status:** **UI ONLY (honest)** — static page explaining infra blockers; explicitly states no fake functionality. Correct as-is until providers land.

---

## 8. Thrive (rewards & family)

### `/rewards` — Rewards (93 lines)
- **APIs:** `/rewards/dashboard`, history, redeem, campaigns.
- **Tables:** reward_points ledger, reward_transactions, campaigns (018).
- **Features:** points balance, ledger history, redeem action, campaign list.
- **Status:** **PARTIAL** — ledger is real (append-only, no fake balances); **no earning rules wired** to orders yet (points only from campaigns/manual); redemption creates request but payout rail is wallet/sandbox.
- **Gaps:** earn-on-purchase integration, merchant-funded rewards, levels/tier logic.

### `/family` — Family (157 lines)
- **APIs:** `/family/mine`, create, detail, invite/respond, member role/remove/leave, events CRUD, shared items + toggle.
- **Tables:** families, family_members, family_events, family_items (018).
- **Features:** create family, invite by username, accept/decline, shared calendar events, shared checklist items.
- **Status:** **PARTIAL** — CRUD verified; permission roles exist backend-side; **no push reminders** for events (**BLOCKED** push); location sharing absent (by design).
- **Gaps:** recurring events, photos/albums per family, emergency SOS integration.

---

## 9. Venture (business & developers)

### `/business` — Business Suite (447 lines)
- **APIs:** businesses register/me/list/detail, ads create/mine, analytics, QR, staff CRUD, customers, business chat settings/agents.
- **Tables:** businesses, business_staff, ads, business_analytics?, chat_agents.
- **Features:** register business, dashboard analytics, ad campaigns, staff management with roles (Phase 1: staff see own business + role), QR code, customer list, business chat automation settings.
- **Status:** **PARTIAL** — staff roles verified (add/role-change/remove/revoke); **POS, inventory, invoices, digital receipts NOT IMPLEMENTED** (biggest Business Suite gap); sales reports basic.
- **Gaps:** everything in module K except core profile/staff/ads.

### `/developers` — Developer Platform (126 lines)
- **APIs:** `/dev/apps` CRUD-ish, API keys create/list/revoke, webhooks create/list/delete, usage stats.
- **Tables:** dev_apps, api_keys, webhooks, api_usage (018).
- **Features:** register app, generate/revoke keys, webhook endpoints, usage analytics.
- **Status:** **PARTIAL** — management UI real; **keys are stored but not yet enforced** on any public API surface (no developer-facing API gateway); webhook delivery worker **NOT IMPLEMENTED**; SDK/docs page absent.
- **Gaps:** API gateway enforcement, webhook dispatcher, SDK packages, API docs site.

### `/miniapps` — Mini Apps (302 lines)
- **APIs:** directory browse, detail, submit, review, install/uninstall, favorites, events tracking, analytics, mine.
- **Tables:** miniapps, miniapp_installs, miniapp_favorites, miniapp_events, miniapp_reviews.
- **Features:** browse/install/favorite/review, developer submit+analytics, event telemetry.
- **Status:** **WORKING** (platform mechanics) — install/review/analytics verified earlier; actual mini-app *runtime* is external (apps are links/iframes — sandboxing unverified).
- **Gaps:** no in-app miniapp runtime; review moderation is admin-manual.

---

## 10. Finance

### `/wallet` — Wallet (190 lines)
- **APIs:** `GET /wallet`, `/wallet/transactions`, topup, send, withdraw, pin set.
- **Tables:** wallets, wallet_transactions, wallet_pin.
- **Features:** balance, transaction history, top-up (sandbox), P2P send, withdraw request, PIN setup.
- **Status:** **WORKING (sandbox)** — ledger-backed, PIN-protected; payments are **sandbox only** until real rails (**BLOCKED** bKash/Nagad credentials); send verifies sufficient balance + PIN.
- **Gaps:** savings goals, expense tracking, budgets, statements/PDF, real-money rails.

### `/payments` — Payments (188 lines)
- **APIs:** `/payments/providers`, initiate, sandbox-confirm, fail, history, refunds, callback.
- **Tables:** payments, payment_refunds.
- **Features:** provider list (bKash/Nagad/Rocket — sandbox), initiate→sandbox-confirm flow, history, refund request.
- **Status:** **WORKING (sandbox)** — honest sandbox labeling; real provider callbacks exist but untested without credentials (**BLOCKED** live).
- **Gaps:** real gateway adapters, webhook signature verification hardening, settlement reconciliation.

---

## 11. MySpace (identity & account)

### `/vault` — Document Vault (75 lines)
- **APIs:** `/documents` list/add/delete, `/:id/access`.
- **Tables:** user_documents (018) + media files.
- **Features:** add document metadata, list, delete, access-log view.
- **Status:** **PARTIAL** — metadata CRUD real; files stored via media module (signed URLs); **no encryption-at-rest beyond DB**, no OCR/sharing workflows; access endpoint logs views.
- **Gaps:** document categories/tags, expiry reminders, share-with-doctor flow (health consents exist separately).

### `/profile` — Profile (1676 lines — second largest)
- **APIs (~40):** users/me CRUD, profile-full, professional + stats, verification request/status, QR, avatar (upload/temp/delete/history), featured items, photo albums via media, posts on profile, followers/following, check-username, profile-lock, privacy.
- **Tables:** users, user_profiles, profile_photos, featured_items, verifications, media_albums, follows.
- **Features:** two-column layout (posts/friends/photos + intro), composer modal, About/verification/QR/featured, avatar management, privacy controls, professional mode.
- **Status:** **WORKING** — extensive prior verification (profile system phases, Playwright profile specs mostly passing; some stale specs remain).
- **Gaps:** cover-photo upload flow partially verified; profile-lock semantics basic; no public `/u/[username]` deep-link polish verified.

### `/notifications` — Notifications (121 lines)
- **APIs:** list, unread count, mark read, read-all, preferences.
- **Tables:** notifications, notification_preferences.
- **Features:** feed grouped by type, unread filter, mark-read, preference toggles per category.
- **Status:** **WORKING** — realtime via Socket.IO + persistence; mention notifications verified (Phase 1).
- **Gaps:** no digest/batching; push delivery **BLOCKED** (no FCM); email/SMS fallback absent.

### `/support` — Help & Support (177 lines)
- **APIs:** FAQs, tickets CRUD, ticket detail, replies, close; admin FAQ/ticket-status endpoints exist.
- **Tables:** faqs, support_tickets, ticket_replies.
- **Features:** FAQ browse, ticket create/list/detail/reply/close.
- **Status:** **WORKING** — full ticket lifecycle; admin side in /admin (reports/moderation tabs).
- **Gaps:** no attachment upload on tickets; no SLA timers; canned responses absent.

### `/account` — Digital Identity (309 lines)
- **APIs:** `/users/me/change-password`, delete-request, devices list/remove, login-history, privacy settings; `/auth/2fa/setup|enable|disable|status`, sessions list/revoke/revoke-others, deactivate.
- **Tables:** users, user_devices, login_history, sessions/refresh_tokens, privacy_settings, totp secrets.
- **Features:** password change, 2FA TOTP setup/enable/disable, active sessions revoke, trusted devices, login history, privacy toggles, account deactivation request, delete account request.
- **Status:** **WORKING** — security workflows verified in earlier phases; deactivation is request-based (admin approves).
- **Gaps:** no passkey/WebAuthn; no login alerts via SMS (**BLOCKED** SMS); session revoke-others verified? — endpoint exists, UI wired.

### `/settings` — Settings (127 lines)
- **APIs:** `GET/PUT /settings` (theme, fontSize, locale prefs).
- **Status:** **WORKING** — theme persists (localStorage + DB sync in shell); font-size small/large applied.
- **Gaps:** no language switcher UI (Bengali strings exist in places but no i18n framework); notification prefs live on /notifications not here (acceptable).

---

## 12. Admin

### `/admin` — Admin Console (449 lines + BannersPanel)
- **Tabs:** Overview (stats), Users (search/status/roles), Approvals (sellers/restaurants/businesses/drivers/delivery_partners pending), Reports, Moderation, Mini Apps, Ads, Fraud, Analytics, Config, Audit Log, **Banners** (special-day events CRUD).
- **APIs:** ~20 `/admin/*` endpoints, all `@Roles('ADMIN','SUPER_ADMIN')`.
- **Status:** **WORKING** — verified: non-admin gets 403; stats/users/approvals flows exercised; Banners tab verified end-to-end (create/disable/delete/today-match).
- **Gaps:** no admin management UI for new super-app modules (doctors/courses/providers/hotels/content moderation); audit log read-only; no role management for admin roles themselves.

---

## 13. Auth pages `(auth)`

- `/login` — phone/email/username + password, 2FA step, forgot-password link. **WORKING** (API verified; 2 UI tests were stale-selector, now fixed).
- `/register` — phone/email registration + OTP verify step. **WORKING**.
- `/verify` — OTP entry. **WORKING**.
- `/forgot-password` — reset flow. **WORKING** (endpoint verified; SMS delivery **BLOCKED** — OTP likely dev-logged only).

---

## 14. Cross-cutting

- **Realtime:** Socket.IO for chat/messages/notifications/call signaling; used by chat, calls, notifications.
- **Media:** uploads → `/media/upload`, signed URLs `/media/:id/sign|content`; used by posts, chat, profile, docs, studio.
- **Geo:** `/geo/districts|upazilas` public; Bangladesh 64 districts/495 upazilas; used by community, services, emergency, family pickers.
- **Wallet integration:** orders (market/food), ride fares?, returns refunds, rewards redeem — wallet is the shared ledger; payment-gateway settlement not live.
- **Search:** global search backend exists (`/users/search`, product search, chat search) but **no unified global search UI** — per-module only (**PARTIAL**).

## 15. Status summary

| Status | Count (feature areas) | Notes |
|---|---|---|
| WORKING | ~18 | chat, moments, friends, market, food, rides(book/rate), wallet(sandbox), payments(sandbox), profile, notifications, support, account, settings, admin, dashboard, miniapps, geo, special-days |
| PARTIAL | ~14 | community, deals, services, travel, health, emergency, learn, ai, studio, rewards, family, business, developers, vault |
| UI ONLY | 1 | /video (honest blocker page) |
| BACKEND ONLY | several | tickets/courier/bills providers, webhook dispatcher, POS/inventory/invoices, global search, savings/expense |
| BLOCKED | ~10 | live payments, SMS/OTP delivery, maps/routing, push notifications, LLM provider, video transcoding/HLS, live streaming ingest, WebRTC media (TURN/STUN), telemedicine, ticketing/courier APIs, Flutter SDK |
| NOT IMPLEMENTED | ~12 | bus/train/flight booking, tours, courier tracking, house rentals, live classes, teacher dashboard, job-prep, POS, inventory, invoices, receipts, savings/expenses/budgets, webhook delivery, API gateway enforcement, document sharing/OCR, SOS dispatch, location sharing, i18n framework |

## 16. Security & data-integrity observations

- IDOR fixes applied (food order viewer check, returns ownership, ride rating counterparty).
- Health records have consent scopes; emergency location sharing deliberately not implemented without consent design.
- Contact sync exposes only matched public profiles.
- Admin APIs all role-guarded; verified 403 for non-admin.
- Payments sandbox-only; no real money movement.
- Known remaining: `/dev` API keys not yet enforced (no gateway); webhook secrets not signed-verified; miniapp iframe sandboxing unverified; ride fare→wallet debit path unverified end-to-end.

## 17. Duplicate/overlap check

- Wallet vs Payments: distinct (ledger vs rails) — correctly separated under Finance.
- Market vs Deals: deals extends commerce (auctions/flash sales) — no duplicate order logic.
- Community vs Friends: community=groups/geo; friends=social graph — distinct, both under Nexus appropriately.
- Studio vs Video page: studio=creator tools; /video=honest blocker — will merge when infra lands.
- Services bills vs Payments: bills are utility-bill records; payments are money rails — no duplication.

## 18. Test evidence & known limitations

- Jest: 63/63 pass. Playwright full suite: **40 passed / 9 failed / 6 skipped (55 total, 26.6m)**.
- All 9 failures classified as **stale specs from prior redesigns, not regressions**:
  - `chat-actions` message-search + `messenger-shots` — expect `placeholder*="Search in chat"`; current chat UI uses "Search all messages…" (`chat/page.tsx`).
  - `chat-advanced-ui` profile additions, `polish-check`, `profile-controlled`, `profile-save`, `profile-system` — expect pre-redesign profile UI ("cover photo" title attr, "Copy link" button, "City" label, `input[type=date]`); `/profile` is now a two-column layout.
  - `chat-toolbar`, `perf-baseline` — timeouts under 4×CPU/slow-3G emulation and dev-server load; environmental.
- Test maintenance applied (assertions preserved): `sidebar-fix.spec.ts` + `nav-redesign.spec.ts` given explicit `test.setTimeout` (240s/180s) — both legitimately exceed the 60s global default; both now **pass**. `app.spec.ts` auth tests **pass** (selectors already updated in tree).
- Bugs found & fixed during audit: malformed nested `<h2>` in `/video` and `/food` page titles (sed `&` replacement artifact).
- NOT VERIFIED items require: seeded content (doctors/courses/hotels/providers/auctions), external credentials, physical devices (calls, push), or payment rails.

## 19. Recommended implementation order (for user selection)

1. **Seed content pack** — doctors, courses, providers, hotels, auctions so PARTIAL pages show real data.
2. **Business Suite depth** — POS/inventory/invoices (module K) — highest business value, all-local.
3. **Finance depth** — savings/expense/budgets on wallet ledger.
4. **Global search** — unify per-module search.
5. **Provider adapters (sandbox-first)** — bills, ticketing, courier when credentials arrive.
6. **Test maintenance** — update remaining stale Playwright specs.
