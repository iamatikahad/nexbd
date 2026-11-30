# NexBD — Complete Module, Feature, Sub-feature & Page Inventory

Inventory of everything that currently exists in the NexBD project, derived from
actual source code (backend modules/controllers, frontend routes/pages, and
page-level UI). Planned or unimplemented items are excluded. Features that are
partially implemented are still listed.

---

## 1. MODULES

### MODULE: Auth (`apps/backend/src/modules/auth`, pages `/login`, `/register`, `/verify`, `/forgot-password`)

- FEATURE: Registration & Login
  - SUB-FEATURE: Phone registration with password & display name
  - SUB-FEATURE: Email registration
  - SUB-FEATURE: OTP verification (dev-mode console OTP when SMS unconfigured)
  - SUB-FEATURE: Login by phone/email/username
  - SUB-FEATURE: JWT access + refresh tokens, token refresh
  - SUB-FEATURE: Logout / session revocation
- FEATURE: Password Recovery
  - SUB-FEATURE: Forgot password (OTP send)
  - SUB-FEATURE: Reset password
- FEATURE: Two-Factor Authentication
  - SUB-FEATURE: 2FA setup
  - SUB-FEATURE: 2FA enable/disable/status
  - SUB-FEATURE: 2FA login step
- FEATURE: Sessions & Devices
  - SUB-FEATURE: Active sessions list
  - SUB-FEATURE: Session revoke / revoke-others
  - SUB-FEATURE: Trusted devices list/trust/remove
  - SUB-FEATURE: Account deactivation

### MODULE: Users & Profiles (`users`, pages `/profile`, `/u/[username]`, `/account`)

- FEATURE: Profile Management
  - SUB-FEATURE: Profile get/update (basic info: name, bio, gender, relationship, work, education, interests, social links, location)
  - SUB-FEATURE: Profile-full view/edit
  - SUB-FEATURE: Professional profile + stats
  - SUB-FEATURE: Privacy settings
  - SUB-FEATURE: Location update
  - SUB-FEATURE: Profile locking
- FEATURE: Media & Identity
  - SUB-FEATURE: Avatar upload (permanent + temporary) / delete
  - SUB-FEATURE: Profile QR code
  - SUB-FEATURE: Featured items (pin content on profile)
  - SUB-FEATURE: Photo history
- FEATURE: Verification & Trust
  - SUB-FEATURE: Verification request (`me/verify`)
  - SUB-FEATURE: Admin verification review queue
- FEATURE: Discovery & Devices
  - SUB-FEATURE: User search
  - SUB-FEATURE: Username availability check (`check-username`)
  - SUB-FEATURE: Public profile by username / user id
  - SUB-FEATURE: Nearby users, online users
  - SUB-FEATURE: Registered devices list/remove
  - SUB-FEATURE: Login history
  - SUB-FEATURE: Account deletion request

### MODULE: Social Feed (`social`, pages `/moments`)

- FEATURE: Posts
  - SUB-FEATURE: Create/edit/delete post, permanent delete, archive, pin
  - SUB-FEATURE: Feed (public/friends scope), user posts, saved posts
  - SUB-FEATURE: Comments (add/delete)
  - SUB-FEATURE: Reactions (like + custom react set), reaction list
  - SUB-FEATURE: Save, share, mentions
- FEATURE: Stories
  - SUB-FEATURE: Create story, story feed, view tracking, story reactions
- FEATURE: Discovery
  - SUB-FEATURE: Hashtags + trending hashtags, hashtag post lists
  - SUB-FEATURE: Activity feed, followers/following lists

### MODULE: Friends (`friends`, page `/friends`)

- FEATURE: Friend Requests
  - SUB-FEATURE: Send request, pending sent/received lists, accept/decline, cancel
- FEATURE: Friends & Contacts
  - SUB-FEATURE: Friends list, friend lists management, contact sync (matched users)
  - SUB-FEATURE: My friend code
- FEATURE: Groups
  - SUB-FEATURE: Create friend group, group management
- FEATURE: Safety Controls
  - SUB-FEATURE: Block/unblock, restricted list, restrict/unrestrict
  - SUB-FEATURE: Snooze user, nearby friends, user report

### MODULE: Chat & Messenger (`chat`, pages `/chat`, `/calls`)

- FEATURE: Conversations
  - SUB-FEATURE: 1:1 & group conversations, create/edit conversation
  - SUB-FEATURE: Conversation detail, members list/search, member roles, member prefs
  - SUB-FEATURE: Join requests (request/accept/decline), invites (create/join/delete)
  - SUB-FEATURE: Conversation labels, clear, unread marker, announce, message requests
- FEATURE: Messaging
  - SUB-FEATURE: Send/edit/delete/recall messages, delivery + read receipts
  - SUB-FEATURE: Reactions, pins, favorites, forwards, polls (create/vote)
  - SUB-FEATURE: Threads/replies, scheduled messages, drafts
  - SUB-FEATURE: Personal notes, folders (create/assign conversations)
  - SUB-FEATURE: Conversation search, message search, conversation export
  - SUB-FEATURE: Media per conversation (kind-based), spam report
- FEATURE: Encryption
  - SUB-FEATURE: Device registration/revocation, key packages, device verification
- FEATURE: Business Chat
  - SUB-FEATURE: Business chat agents (assign/remove), chat settings (auto-reply)
- FEATURE: Calls (signaling + history)
  - SUB-FEATURE: Voice/video call invite, answer/reject/end, signaling relay
  - SUB-FEATURE: Call history list (`/calls` page), per-conversation calls

### MODULE: Media (`media`)

- FEATURE: Uploads & Albums
  - SUB-FEATURE: File upload
  - SUB-FEATURE: Albums CRUD, add/remove photos, reorder photos
  - SUB-FEATURE: My albums, album detail
  - SUB-FEATURE: Signed content access (`:id/sign`, `:id/content`)

### MODULE: Notifications (`notifications`, page `/notifications`)

- FEATURE: Notification Center
  - SUB-FEATURE: Notification list (all/unread), unread count
  - SUB-FEATURE: Mark read / mark all read
  - SUB-FEATURE: Notification preferences get/update

### MODULE: Settings (`settings`, page `/settings`)

- FEATURE: App Settings
  - SUB-FEATURE: Settings get/update (server-side)
  - SUB-FEATURE: Theme (light/dark/system), interface language, font size
  - SUB-FEATURE: High contrast, reduce motion
  - SUB-FEATURE: Legal section

### MODULE: Geo (`geo` — no dedicated page; consumed by forms/search)

- FEATURE: Reference Data
  - SUB-FEATURE: Districts list
  - SUB-FEATURE: Upazilas list

### MODULE: Marketplace / Commerce (`commerce`, pages `/market`, `/deals`)

- FEATURE: Catalog
  - SUB-FEATURE: Products CRUD, product detail, search, categories
  - SUB-FEATURE: Product variants (create/update/delete)
  - SUB-FEATURE: Product reviews
- FEATURE: Cart & Wishlist
  - SUB-FEATURE: Cart items add/update/remove/clear
  - SUB-FEATURE: Wishlist add/remove/list
- FEATURE: Orders
  - SUB-FEATURE: Checkout, my orders, order detail, tracking, status updates
  - SUB-FEATURE: Returns request/review, disputes open/review
- FEATURE: Sellers & Storefronts
  - SUB-FEATURE: Seller registration/profile, my seller dashboard
  - SUB-FEATURE: Seller orders, seller returns
  - SUB-FEATURE: Storefront create, public store page (`store/:slug`)
- FEATURE: Promotions
  - SUB-FEATURE: Coupons create/list/update
  - SUB-FEATURE: Flash sales list/create
  - SUB-FEATURE: Auctions create/bid/settle, my bids

### MODULE: Food & Delivery (`food`, page `/food`)

- FEATURE: Restaurants
  - SUB-FEATURE: Restaurant registration, my restaurant profile, pending approval state
  - SUB-FEATURE: Menu items add, availability toggle
  - SUB-FEATURE: Restaurant reviews
- FEATURE: Ordering
  - SUB-FEATURE: Browse restaurants/menu, place order
  - SUB-FEATURE: Scheduled orders list
  - SUB-FEATURE: My orders, order status updates, delivery tracking
  - SUB-FEATURE: Restaurant order queue, order status management

### MODULE: Rides (`rides`, page `/rides`)

- FEATURE: Ride Booking
  - SUB-FEATURE: Request ride, fare estimate, ride list/detail
  - SUB-FEATURE: Ride status updates, cancel, live tracking
  - SUB-FEATURE: Ratings (rate rider / ride ratings)
- FEATURE: Driver
  - SUB-FEATURE: Driver registration/profile, online toggle, location updates
  - SUB-FEATURE: Nearby drivers, incoming requests, accept ride
  - SUB-FEATURE: Driver trip history, active rides

### MODULE: Travel (`travel`, page `/travel`)

- FEATURE: Hotels & Bookings
  - SUB-FEATURE: Hotel list/detail, hotel create/update (provider side)
  - SUB-FEATURE: Booking request, my bookings, cancel booking

### MODULE: Health API (`health` — infrastructure only)

- FEATURE: Health Check
  - SUB-FEATURE: Public `/health` endpoint with DB status

### MODULE: Healthcare (`healthcare`, page `/health`)

- FEATURE: Directory
  - SUB-FEATURE: Doctors list/detail, doctor status updates
  - SUB-FEATURE: Hospitals list
  - SUB-FEATURE: Diagnostics list
- FEATURE: Appointments & Records
  - SUB-FEATURE: Appointments create/list/update
  - SUB-FEATURE: Medical records create/list/delete
  - SUB-FEATURE: Prescriptions list/create
  - SUB-FEATURE: Consents get/update per scope
- FEATURE: Doctor Portal
  - SUB-FEATURE: Doctor profile (`doctor/me`), doctor appointment queue

### MODULE: Emergency (`emergency`, page `/emergency`)

- FEATURE: Emergency Contacts
  - SUB-FEATURE: Contact CRUD, primary flag
- FEATURE: Blood Donor (legacy surface)
  - SUB-FEATURE: Donor search by blood group/district/upazila
  - SUB-FEATURE: My donor profile get/upsert
- FEATURE: Hospitals
  - SUB-FEATURE: Nearby/public hospital lookup

### MODULE: Blood Donation (`blood`, pages `/blood/*`, `/verify/*`)

- FEATURE: Donor Profiles
  - SUB-FEATURE: Registration/upsert, update, profile view
  - SUB-FEATURE: Availability statuses, deactivation/reactivation
  - SUB-FEATURE: Privacy settings, consent tracking
  - SUB-FEATURE: Verification status + admin moderation (verify/reject/suspend/restore)
- FEATURE: Donor Discovery
  - SUB-FEATURE: Search (blood group, district/upazila/division, org, privacy-aware)
  - SUB-FEATURE: Nearby/radius search with distance
  - SUB-FEATURE: Rule-based recommendations with scores and reasons
  - SUB-FEATURE: Donation history per donor
- FEATURE: Blood Requests
  - SUB-FEATURE: Create/update/cancel requests (normal/urgent/emergency/hospital/org)
  - SUB-FEATURE: Duplicate-open-request guard, report suspicious request
  - SUB-FEATURE: Status workflow (DRAFT→PENDING→APPROVED→SEARCHING→DONOR_ACCEPTED→COMPLETED etc.)
  - SUB-FEATURE: Admin/org moderation (verify/approve/reject)
  - SUB-FEATURE: Donor assign/unassign
- FEATURE: Donor Responses
  - SUB-FEATURE: Eligible requests list, accept/decline with message
  - SUB-FEATURE: Blood-group compatibility enforcement, duplicate-response prevention
- FEATURE: Emergency Alerts
  - SUB-FEATURE: Emergency fan-out to compatible opted-in donors
  - SUB-FEATURE: Per-donor notification rows + `alert_sent_at`, failure isolation
- FEATURE: Donations & Verification
  - SUB-FEATURE: Record donation (PENDING), verify/reject by authorized roles
  - SUB-FEATURE: Donation history, statistics
  - SUB-FEATURE: Verified donation → auto certificate + rewards ledger entry (+10 EARN)
- FEATURE: Organizations
  - SUB-FEATURE: Org register/list/detail/update, verification/suspend/restore
  - SUB-FEATURE: Membership join/approve/reject/remove, org admin roles
- FEATURE: Donation Camps
  - SUB-FEATURE: Camp create/update, submit/approve/reject/publish/cancel/complete
  - SUB-FEATURE: Registration, cancellation, capacity enforcement, check-in
- FEATURE: Hospital Portal
  - SUB-FEATURE: Hospital affiliations, staff management
  - SUB-FEATURE: Request queues, hospital dashboard stats
- FEATURE: Blood Banks & Inventory
  - SUB-FEATURE: Bank register/list/verify, staff roles
  - SUB-FEATURE: Unit receive → quarantine → screen (pass/fail/quarantine) → available
  - SUB-FEATURE: Reserve/release/issue/discard/recall/expire transitions
  - SUB-FEATURE: Inventory transactions, stock reports, expiring-unit queries
- FEATURE: Ambulance Coordination
  - SUB-FEATURE: Ambulance register/list, trips create/status transitions
- FEATURE: Digital Cards & Certificates
  - SUB-FEATURE: Donor card data + QR verify code
  - SUB-FEATURE: Certificate issue/revoke (verified records only), public verify
- FEATURE: Administration
  - SUB-FEATURE: Stats dashboard, donor/donation/request queues, audit log, donation reports

### MODULE: Community (`community`, page `/community`)

- FEATURE: Communities
  - SUB-FEATURE: Create/list/detail, join/leave
  - SUB-FEATURE: Members list, role update, ban
- FEATURE: Content
  - SUB-FEATURE: Announcements create/pin
  - SUB-FEATURE: Local listings create/close

### MODULE: Education (`education`, page `/learn`)

- FEATURE: Courses
  - SUB-FEATURE: Course create/update/list/detail, lessons create/list
  - SUB-FEATURE: Enroll, progress update, my learning
- FEATURE: Quizzes & Certificates
  - SUB-FEATURE: Quiz create/list/detail, attempts, pass/fail
  - SUB-FEATURE: Earned certificates list

### MODULE: Family (`family`, page `/family`)

- FEATURE: Families
  - SUB-FEATURE: Create/list/detail, invite, respond, leave, remove member, member roles
- FEATURE: Shared Planning
  - SUB-FEATURE: Family events create/delete
  - SUB-FEATURE: Shared items create/toggle/delete

### MODULE: Rewards (`rewards`, page `/rewards`)

- FEATURE: Points & Ledger
  - SUB-FEATURE: Dashboard balance, points history
  - SUB-FEATURE: Redeem points
- FEATURE: Campaigns
  - SUB-FEATURE: Campaign list/create/update
  - SUB-FEATURE: Blood donations post `BLOOD_DONATION` earn entries into this ledger

### MODULE: Payments (`payments`, page `/payments`)

- FEATURE: Payment Processing
  - SUB-FEATURE: Initiate payment, payment detail, history
  - SUB-FEATURE: Provider list, provider callback
  - SUB-FEATURE: Refund request, refunds list
  - SUB-FEATURE: Sandbox confirm/fail (dev)

### MODULE: Wallet (`wallet`, page `/wallet`)

- FEATURE: Wallet
  - SUB-FEATURE: Balance overview, transactions history
  - SUB-FEATURE: Top-up, send money, withdraw
  - SUB-FEATURE: PIN management

### MODULE: Business Suite (`business`, page `/business`)

- FEATURE: Business Profiles
  - SUB-FEATURE: Register business, my businesses, public directory/detail
  - SUB-FEATURE: Verification submission/status
- FEATURE: Staff
  - SUB-FEATURE: Staff add/remove
- FEATURE: Analytics & Customers
  - SUB-FEATURE: Business analytics, customer list
  - SUB-FEATURE: Business QR code
- FEATURE: Ads
  - SUB-FEATURE: Create/list my ad campaigns, admin review flow

### MODULE: Mini Apps (`miniapps`, page `/miniapps`)

- FEATURE: App Directory
  - SUB-FEATURE: Browse/search apps, app detail
  - SUB-FEATURE: Install/uninstall, favorites, reviews
  - SUB-FEATURE: Installed list, my apps, submit for review
- FEATURE: Developer Side
  - SUB-FEATURE: Per-app analytics, event tracking

### MODULE: Developer Platform (`devplatform`, page `/developers`)

- FEATURE: App Management
  - SUB-FEATURE: Create/list my apps
- FEATURE: Credentials
  - SUB-FEATURE: API keys create/list/revoke
  - SUB-FEATURE: Webhooks create/list/delete
  - SUB-FEATURE: Usage stats

### MODULE: Document Vault (`documents`, page `/vault`)

- FEATURE: Secure Documents
  - SUB-FEATURE: Document upload/list/delete
  - SUB-FEATURE: Access grant (`:id/access`)

### MODULE: Support (`support`, page `/support`)

- FEATURE: Help Center
  - SUB-FEATURE: FAQ list
  - SUB-FEATURE: Ticket create/list/detail, replies, close
- FEATURE: Admin Side
  - SUB-FEATURE: Ticket queue + status update
  - SUB-FEATURE: FAQ create (admin)

### MODULE: Admin (`admin`, page `/admin`)

- FEATURE: Dashboard & Users
  - SUB-FEATURE: Platform stats/analytics
  - SUB-FEATURE: User list, role grant/remove, user status
- FEATURE: Moderation
  - SUB-FEATURE: Moderation queue + review, pending entity approvals
  - SUB-FEATURE: Ad review, mini-app review
  - SUB-FEATURE: Reports list + resolve
  - SUB-FEATURE: Fraud list, audit logs, platform config
  - SUB-FEATURE: Special-day banners management (via specialdays module)

### MODULE: Special Days (`specialdays` — admin-managed banners surfaced in app)

- FEATURE: Day Banners
  - SUB-FEATURE: Today's banner (public)
  - SUB-FEATURE: Admin CRUD for special-day banners

### MODULE: AI Assistant (`ai`, page `/ai`)

- FEATURE: Assistant
  - SUB-FEATURE: Service status, usage stats
  - SUB-FEATURE: Conversations create/list, messages send/history
  - SUB-FEATURE: Gateway for realtime assistant channel

### MODULE: Entertainment (`entertainment`, pages `/studio`, `/video`)

- FEATURE: Video
  - SUB-FEATURE: Video feed, upload, my videos, ready/processing status
- FEATURE: Podcasts
  - SUB-FEATURE: Podcast list/detail, create, add episodes
- FEATURE: Live
  - SUB-FEATURE: Live stream list/create/end, my live streams
  - SUB-FEATURE: `/video` page is an honest "not available yet" blocker page

### MODULE: Local Services (`services`, page `/services`)

- FEATURE: Service Marketplace
  - SUB-FEATURE: Categories list/seed
  - SUB-FEATURE: Provider register/profile/status, my bookings
  - SUB-FEATURE: Booking create/list/update, bills create/pay

---

## 2. COMPLETE PAGE LIST

Authenticated app pages (`apps/web/src/app/(app)/`):

| # | Route | Page |
|---|-------|------|
| 1 | `/dashboard` | Dashboard (service launcher) |
| 2 | `/chat` | Chat / Messenger |
| 3 | `/calls` | Calls (call history) |
| 4 | `/friends` | Friends |
| 5 | `/moments` | Moments (feed/stories) |
| 6 | `/community` | Community |
| 7 | `/market` | Marketplace |
| 8 | `/deals` | Deals (auctions/flash sales/disputes/storefront) |
| 9 | `/food` | Food & Delivery |
| 10 | `/services` | Daily Services |
| 11 | `/rides` | Rides |
| 12 | `/travel` | Travel |
| 13 | `/health` | Health |
| 14 | `/emergency` | Emergency |
| 15 | `/learn` | Learn |
| 16 | `/ai` | AI Assistant |
| 17 | `/studio` | Studio (video/podcast/live creator) |
| 18 | `/video` | Videos & Live (blocker page) |
| 19 | `/rewards` | Rewards |
| 20 | `/family` | Family |
| 21 | `/business` | Business Suite |
| 22 | `/developers` | Developer Platform |
| 23 | `/miniapps` | Mini Apps |
| 24 | `/wallet` | Wallet |
| 25 | `/payments` | Payments |
| 26 | `/vault` | Document Vault |
| 27 | `/profile` | Profile (own) |
| 28 | `/u/[username]` | Public user profile |
| 29 | `/notifications` | Notifications |
| 30 | `/support` | Help & Support |
| 31 | `/account` | Digital Identity / Account |
| 32 | `/settings` | Settings |
| 33 | `/admin` | Admin Console |
| 34 | `/blood` | Blood dashboard |
| 35 | `/blood/profile` | Donor profile |
| 36 | `/blood/donors` | Find blood donors |
| 37 | `/blood/requests` | Blood requests list |
| 38 | `/blood/requests/new` | New blood request |
| 39 | `/blood/requests/[id]` | Blood request detail |
| 40 | `/blood/history` | Donation history & certificates |
| 41 | `/blood/organizations` | Volunteer organizations |
| 42 | `/blood/camps` | Donation camps |
| 43 | `/blood/hospitals` | Hospital portal |
| 44 | `/blood/bloodbanks` | Blood banks & inventory |
| 45 | `/blood/ambulance` | Ambulance coordination |
| 46 | `/blood/card` | Digital donor card |
| 47 | `/blood/admin` | Blood admin |

Auth pages (`apps/web/src/app/(auth)/`):

| # | Route | Page |
|---|-------|------|
| 48 | `/login` | Sign in |
| 49 | `/register` | Create account |
| 50 | `/forgot-password` | Reset password |
| 51 | `/verify` | Verify OTP |

Public / system pages:

| # | Route | Page |
|---|-------|------|
| 52 | `/` | Root redirect → `/dashboard` |
| 53 | `/verify/blood/[code]` | Public blood donor QR verification |
| 54 | `/verify/cert/[code]` | Public certificate verification |
| 55 | `/_not-found` | 404 page |

Hidden / not-in-navigation pages: `/u/[username]` (reachable via profile links),
`/verify/*` (public QR landing pages), `/video` (linked but shows honest
unavailable state), `/deals` (linked via market nav flows).

---

## 3. TOTALS

- **Modules:** 33
- **Features:** 83
- **Sub-features:** 211
- **Pages:** 55
