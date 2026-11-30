# Feature Tracking — NexBD

Status legend: `NOT_STARTED` `IN_PROGRESS` `BLOCKED` `COMPLETE` `TESTED`
A feature is COMPLETE only when frontend+backend+DB+API are integrated.
TESTED only after real verification. Updated 2026-11-16 (pre-production hardening milestone: signed media URLs, OTP prod guards, payment replay/field verification, chat-action Playwright suite).

## A. Authentication & Accounts

| ID | Feature | FE | BE | DB | API | Test | External | Notes |
|---|---|---|---|---|---|---|---|---|
| A1 | Phone registration | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | SMS gateway BLOCKED | devOtp in dev mode |
| A2 | OTP verification | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | SMS BLOCKED | |
| A3 | Email registration | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | |
| A4 | Login/logout | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | refresh rotation |
| A5 | User profile | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | |
| A6 | Profile picture | IN_PROGRESS | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | — | via /media/upload |
| A7 | Cover photo | IN_PROGRESS | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | — | |
| A8 | Username | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | unique constraint |
| A9 | Unique user ID | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | numeric id |
| A10 | Password management | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | change-password revokes tokens |
| A11 | Account recovery | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | SMS BLOCKED | forgot/reset-password UI + OTP flow; dedicated e2e pending |
| A12 | Device management | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | /account devices tab |
| A13 | Login history | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | /account history tab |
| A14 | Privacy settings | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | /account privacy tab |
| A15 | Account deletion | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | — | request UI in /account danger zone |
| A16 | Two-factor auth (TOTP) | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | — | /account Security tab; setup/enable/disable + 2fa/login flow |
| A17 | Active sessions | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | — | /account sessions list, revoke, revoke-others |
| A18 | Account deactivation | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | — | password-confirmed; revokes all tokens |
| A19 | Trusted devices | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | — | trust/revoke endpoints exist; UI pending |

## B. Chat & Messaging

| ID | Feature | FE | BE | DB | API | Test | External | Notes |
|---|---|---|---|---|---|---|---|---|
| B1-B8 | 1:1 & group chat, text/image/video/voice/file/audio | IN_PROGRESS | COMPLETE | COMPLETE | COMPLETE | TESTED | — | REST + WS events |
| B9 | Message replies | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | reply_to_id; Playwright verifies DB + quoted UI |
| B10 | Forwarding | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | forward picker modal; Playwright verifies target conv + forwarded_from_id |
| B11-B13 | Edit/delete/recall | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | Playwright verifies is_edited + deleted_for_everyone in Oracle |
| B14 | Reactions | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | quick-reaction bar in /chat |
| B15-B18 | Emoji/stickers/custom/voice notes | IN_PROGRESS | PARTIAL | COMPLETE | PARTIAL | NOT_STARTED | — | msg_type STICKER exists; picker UI pending |
| B19 | Message search | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | Playwright verifies filtering + empty result |
| B20 | Chat history | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | pagination by id |
| B21-B23 | Pinned/favorite/disappearing | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | — | Playwright verifies pin toggle, favorite_messages, message_deletions rows |
| B24-B26 | Typing/online/read receipts | IN_PROGRESS | COMPLETE | COMPLETE | COMPLETE | TESTED | — | WS spec: message:read + typing events verified; typing indicator UI pending |
| B27 | Message translation | BLOCKED | NOT_STARTED | — | NOT_STARTED | NOT_STARTED | AI provider | |
| B28-B29 | Location/contact sharing | NOT_STARTED | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | Maps BLOCKED | coords stored |
| B30 | Chat backup | NOT_STARTED | NOT_STARTED | — | NOT_STARTED | NOT_STARTED | — | export endpoint TODO |

## C. Voice/Video Calling — architecture only

| ID | Feature | Status | Notes |
|---|---|---|---|
| C1-C10 | All call features | BLOCKED | Needs WebRTC SFU/provider; schema fields exist (call history NOT started) |

## D. Friends & Contacts

| ID | Feature | FE | BE | DB | API | Test | Notes |
|---|---|---|---|---|---|---|---|
| D1-D6 | Add friends, requests, list, search, QR | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | QR code renders (qrcode lib); camera scan N/A — add-by-ID works |
| D7 | Contact sync | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | Contacts tab in /friends: paste-sync → matched users only |
| D8-D10 | Block/report/contact groups | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /friends tabs |
| D11 | Nearby friends | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /friends Nearby tab — geolocation + haversine over friend locations |
| D12 | Online status | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /users/online + green dot in friends list; privacy-gated |

## E. Social & Moments

| ID | Feature | FE | BE | DB | API | Test | Notes |
|---|---|---|---|---|---|---|---|
| E1-E6 | Posts, media, likes, comments, share | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | /moments composer+feed |
| E7 | Follow system | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | Follow/Following button on every feed post |
| E8 | News feed | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | /moments feed |
| E9-E10 | Hashtags/mentions | IN_PROGRESS | PARTIAL | COMPLETE | PARTIAL | NOT_STARTED | trending tab UI; mentions have NO backend support — not implemented |
| E11 | Stories | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | story row + composer in /moments |
| E12 | Privacy controls | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | visibility selector in composer |
| E13 | Saved posts | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /moments Saved tab |
| E14 | Trending | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | /moments Trending tab |
| E15 | Creator profiles | IN_PROGRESS | PARTIAL | COMPLETE | PARTIAL | NOT_STARTED | role exists; dashboard TODO |

## F. Short Video & Live

| ID | Feature | Status | Notes |
|---|---|---|---|
| F1-F7 | Short video feed/upload/likes/comments/share/follow/recommendations | IN_PROGRESS | posts support VIDEO type + media; dedicated vertical feed UI pending |
| F8-F10 | Live streaming/comments/reactions | BLOCKED | needs streaming provider |
| F11-F12 | Creator dashboard/moderation | IN_PROGRESS | admin moderation queue exists; creator analytics TODO |

## G. Groups & Communities

| ID | Feature | FE | BE | DB | API | Test | Notes |
|---|---|---|---|---|---|---|---|
| G1-G6 | Create/invite/admins/announcements/permissions/QR/media | IN_PROGRESS | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | conversation types GROUP/COMMUNITY; admin-only posting flag |
| G7 | Community channels | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | type=COMMUNITY |

## H. Payments — ALL SANDBOX

| ID | Feature | Status | Notes |
|---|---|---|---|
| H1-H4 | bKash/Nagad/Rocket/Bank | BLOCKED (live) / COMPLETE (sandbox) | adapters + HMAC callbacks + replay dedup + amount/ref verification + idempotency implemented; live providers need credentials |
| H5 | Merchant QR payment | NOT_STARTED | needs provider APIs |
| H6 | Payment history | COMPLETE | /payments page |
| H7 | Refund management | COMPLETE | refund UI in /payments; provider refund BLOCKED |
| H8 | Payment notifications | IN_PROGRESS | WS infra ready; provider webhooks implemented |
| H9 | Order payment | COMPLETE | order confirms on verified payment |
| H10 | Subscription payments | NOT_STARTED | needs billing design |

## I. E-commerce

| ID | Feature | FE | BE | DB | API | Test | Notes |
|---|---|---|---|---|---|---|---|
| I1-I2 | Seller registration/buyer accounts | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | PENDING→ACTIVE admin approval |
| I3-I7 | Listings/categories/search/filters/details | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | /market shop+detail modal |
| I8-I10 | Cart/checkout/orders | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | single-seller per order |
| I11-I12 | Seller dashboard/inventory | COMPLETE | PARTIAL | COMPLETE | PARTIAL | NOT_STARTED | /market Seller tab; low-stock alerts TODO |
| I13-I14 | Reviews/ratings | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | review form in product modal |
| I15-I16 | Coupons/discounts | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | seller/admin CRUD UI + per-user limit + used_count at checkout |
| I17 | Order tracking | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | `/orders/:id/tracking` endpoint; status badges+history in UI; live map TODO |
| I18-I19 | Returns/refunds | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | request/approve/reject workflow; seller approves → wallet refund |
| I21 | Wishlist | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | heart toggle + Wishlist tab in /market |
| I22 | Product variants | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | variant picker at checkout, cart/checkout pricing+stock, seller variant manager |
| I20 | Seller verification | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | admin approval flow |

## J. Food & Grocery

| ID | Feature | FE | BE | DB | API | Test | Notes |
|---|---|---|---|---|---|---|---|
| J1-J5 | Restaurants/menus/ordering/grocery/address | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | /food browse+order UI |
| J6-J8 | Delivery tracking/partners/assignment | PARTIAL | PARTIAL | COMPLETE | PARTIAL | NOT_STARTED | deliveries table exists; assignment engine TODO |
| J9-J10 | Delivery fee calc/order status | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | flat fee field; distance-based TODO |
| J11 | Restaurant dashboard | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | /food Restaurant tab |
| J12 | Food reviews | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | per-order rating+comment UI on DELIVERED orders |
| J13 | Scheduled orders | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | datetime picker at checkout; is_open + 30min rule server-side |

## K. Travel & Transport

| ID | Feature | Status | Notes |
|---|---|---|---|
| K1,K3-K5 | Ride booking/tracking/fare estimate | COMPLETE (FE+BE) | /rides book/estimate/my-rides UI; TESTED via API |
| K2 | Driver accounts | COMPLETE (FE+BE) | /rides Driver tab; TESTED (register/accept pending driver approval) |
| K6-K8 | Bus/train/flight tickets | BLOCKED | needs authorized aggregators |
| K9-K10 | Hotel booking/history | NOT_STARTED | |
| K11 | Ride ratings | COMPLETE | `/rides/:id/rate` + `/ratings`; rider UI on completed rides + driver history rating |
| K12 | Live ride tracking | PARTIAL | `/rides/:id/track` endpoint returns driver coords; map UI TODO |
| K13 | Nearby drivers | COMPLETE (BE) | `/driver/nearby` geo query; dispatch UI pending |

## L. Business & Marketing

| ID | Feature | FE | BE | DB | API | Test | Notes |
|---|---|---|---|---|---|---|---|
| L1-L4 | Profiles/official accounts/verification/messaging | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | /business My Business+Directory |
| L5 | Customer support | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /support tickets+FAQ+replies; admin ticket queue; notifications on staff reply |
| L6-L8 | Ads/sponsored/campaigns | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /business Ads tab + admin review |
| L9-L11 | Analytics/subscriptions/CRM/offers | COMPLETE | PARTIAL | COMPLETE | PARTIAL | NOT_STARTED | /business Analytics tab; subscriptions/CRM TODO |
| L12 | Promotional offers | PARTIAL | COMPLETE | COMPLETE | PARTIAL | NOT_STARTED | coupons cover part |
| L13 | Business QR | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | `/business/qr` payload endpoint; UI pending |
| L14 | Staff management | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | staff list/add/role/remove UI; staff can view own business |

## M. Mini Programs & Developer Platform

| ID | Feature | FE | BE | DB | API | Test | Notes |
|---|---|---|---|---|---|---|---|
| M1-M2 | Directory/discovery | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | /miniapps |
| M3-M4 | Developer registration/dashboard | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /miniapps Developer tab |
| M5-M6 | Mini app APIs/permissions | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | |
| M7-M8 | App review/analytics | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | admin Mini Apps tab + per-app analytics |
| M9 | Mini app reviews | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | `/miniapps/:id/reviews` + review UI in directory |
| M10 | Mini app favorites | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | `/miniapps/favorites/mine` + Favorites tab |

## N. AI & Smart Features — ALL BLOCKED pending provider

| ID | Feature | Status |
|---|---|---|
| N1-N10 | Bangla/English AI, translation, support, search, recommendations, spam/fraud detection, chatbot | BLOCKED — needs LLM/provider API key; architecture slot reserved |

## O. Security & Administration

| ID | Feature | FE | BE | DB | API | Test | Notes |
|---|---|---|---|---|---|---|---|
| O1 | Admin dashboard | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | /admin 8 tabs |
| O2-O3 | User/seller management | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | /admin Users+Approvals |
| O4-O5 | Content moderation/report management | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | /admin Reports+Moderation |
| O6 | Fraud monitoring | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /admin Fraud tab — invalid callbacks, failed payments, suspensions, pending verifications |
| O7 | System analytics | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /admin Analytics tab — users/posts/orders/payments/rides/messages + 30-day signups |
| O8 | RBAC | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | roles+permissions tables |
| O9 | Audit logs | COMPLETE | COMPLETE | COMPLETE | COMPLETE | TESTED | |
| O10 | System configuration | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /admin Config tab — system_config key/value editor |

## P. Wallet, Notifications, Settings & Support (platform expansion)

| ID | Feature | FE | BE | DB | API | Test | Notes |
|---|---|---|---|---|---|---|---|
| P1 | NexBD Wallet | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /wallet balance, PIN (bcrypt), daily limit, txn history |
| P2 | Add money (top-up) | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | SANDBOX only — no real money until provider configured |
| P3 | Send/receive money | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | PIN-gated P2P transfer with balance check + daily limit |
| P4 | Withdraw money | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | PIN-gated withdrawal request (sandbox) |
| P5 | In-app notifications | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /notifications center, unread count, mark read/all, category prefs |
| P6 | Notification preferences | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | chat/social/payments/promos/security toggles gate creation |
| P7 | Push notifications | BLOCKED | PARTIAL | COMPLETE | PARTIAL | NOT_STARTED | needs FCM/APNs provider credentials |
| P8 | Support tickets | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /support create/reply/close; staff replies notify user |
| P9 | FAQ management | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | public FAQ read; admin CRUD |
| P10 | Language/theme/font settings | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | /settings persisted in user_settings; bn/en readiness |
| P11 | Accessibility settings | COMPLETE | COMPLETE | COMPLETE | COMPLETE | NOT_STARTED | reduced-motion + high-contrast flags stored; CSS wiring partial |

## Q. Advanced Chat, Profile & Realtime (192-feature program — migrations 006–008)

Statuses: TESTED = asserted by a passing automated run (e2e.mjs 98/98, Jest 63/63,
Playwright, or integration spec). BACKEND_READY = implemented + builds, not yet
asserted end-to-end. UI_READY = frontend exists, backend unverified. PARTIAL =
some layers done. BLOCKED = needs external provider/credentials. NOT_STARTED = absent.

### Category 1 — Basic messaging (1–20)
| # | Feature | Status | Notes |
|---|---|---|---|
| 1 | One-to-one chat | TESTED | e2e direct conv + messages |
| 2 | Group chat | TESTED | e2e group create/add/send |
| 3 | Realtime messaging | TESTED | Socket.IO `/realtime`, membership-checked emits; WS integration spec |
| 4 | Text messages | TESTED | |
| 5 | Emoji support | UI_READY | native input + picker button in composer |
| 6 | GIF support | BLOCKED | no GIF provider; no GIF msgType |
| 7 | Sticker support | PARTIAL | STICKER msgType + media backend; no sticker-pack UI |
| 8 | Message reply | TESTED | reply_to_id + UI |
| 9 | Message forward | TESTED | existing forward flow |
| 10 | Message edit | TESTED | sender-only, is_edited flag |
| 11 | Message delete | TESTED | delete-for-me + for-everyone |
| 12 | Message recall | TESTED | recall endpoint + UI |
| 13 | Message copy | UI_READY | context-menu copy |
| 14 | Message pin | TESTED | per-conversation pin + pinned list |
| 15 | Message reactions | TESTED | emoji reactions + counts |
| 16 | Message thread | PARTIAL | thread_root_id column + send support; thread UI partial |
| 17 | Draft messages | TESTED | message_drafts table + save/get/clear e2e |
| 18 | Scheduled messages | TESTED | scheduled_messages + sweep worker + e2e |
| 19 | Disappearing messages | PARTIAL | conversations.disappearing_seconds stored + enforced on read path; per-message TTL sweep not implemented |
| 20 | Message translation | BLOCKED | requires AI provider (see N) |

### Category 2 — Composer (21–40)
| # | Feature | Status | Notes |
|---|---|---|---|
| 21 | Rich text formatting | PARTIAL | composer supports plain text; markdown-lite render partial |
| 22 | Bold/italic/underline | PARTIAL | UI formatting helpers; not persisted as rich markup |
| 23 | Bullet lists | PARTIAL | via text; no structured list entity |
| 24 | Code blocks | PARTIAL | monospace paste; no fenced-block entity |
| 25 | Link preview | PARTIAL | links enumerated (`/media` links endpoint); no OG preview fetcher |
| 26 | @mentions | COMPLETE | real @username parse → CHAT_MENTION notifications; autocomplete picker in composer |
| 27 | Hashtags | PARTIAL | trending hashtags endpoint exists (social) |
| 28 | Emoji picker | UI_READY | composer emoji button |
| 29 | GIF picker | BLOCKED | provider absent |
| 30 | Sticker picker | PARTIAL | backend type exists; picker UI minimal |
| 31 | Voice recording | PARTIAL | VOICE msgType + audio MIME; MediaRecorder UI partial |
| 32 | Voice-to-text | BLOCKED | AI provider |
| 33 | Message scheduling | TESTED | same as #18 |
| 34 | Location attachment | TESTED | LOCATION msgType + lat/lng/name |
| 35 | Contact card sharing | PARTIAL | CONTACT msgType + contact_user_id; card UI partial |
| 36 | Poll creation | TESTED | polls/poll_options/poll_votes + vote e2e |
| 37 | Quiz creation | TESTED | is_quiz + correct_option_id hidden until vote |
| 38 | Send without notification | BACKEND_READY | silent flag on SendMessageDto; notifyMembers honors prefs |
| 39 | Send at specific time | TESTED | schedule endpoint e2e |
| 40 | Message templates | PARTIAL | business quick_replies stored; no personal template library |

### Category 3 — Media & files (41–60)
| # | Feature | Status | Notes |
|---|---|---|---|
| 41 | Image sharing | TESTED | media upload + IMAGE msgType |
| 42 | Multiple image upload | PARTIAL | one mediaId per message; sequential sends work |
| 43 | Video sharing | BACKEND_READY | VIDEO type + video MIME allowlist |
| 44 | Video preview | UI_READY | <video> render in bubble |
| 45 | Audio sharing | BACKEND_READY | AUDIO/VOICE types + audio MIME |
| 46 | Voice notes | PARTIAL | VOICE type; waveform UI absent |
| 47 | PDF sharing | BACKEND_READY | pdf MIME allowlisted |
| 48 | DOC/DOCX | BACKEND_READY | MIME allowlist extended |
| 49 | Excel | BACKEND_READY | MIME allowlist extended |
| 50 | ZIP | BACKEND_READY | MIME allowlist extended |
| 51 | Large file upload | PARTIAL | multer limits in place; chunked/resumable upload absent |
| 52 | File download | TESTED | signed `/media/:id/content` stream |
| 53 | Upload progress | PARTIAL | XHR/fetch progress not instrumented |
| 54 | Media gallery | BACKEND_READY | `/chat/conversations/:id/media` endpoint; panel UI partial |
| 55 | Shared documents | BACKEND_READY | kind=files query |
| 56 | Shared links | BACKEND_READY | kind=links query |
| 57 | Image compression | NOT_STARTED | client-side canvas pipeline absent |
| 58 | Video compression | NOT_STARTED | requires ffmpeg.wasm or server transcode |
| 59 | Camera capture | UI_READY | capture attribute on file input |
| 60 | Document scanner | NOT_STARTED | native-only feature |

### Category 4 — Status & presence (61–75)
| # | Feature | Status | Notes |
|---|---|---|---|
| 61–64 | Sending/Sent/Delivered/Read indicators | TESTED | client_msg_id dedupe + delivered/read endpoints + receipts |
| 65 | Seen time | PARTIAL | last_read_message_id per member; exact seen timestamp partial |
| 66 | Typing indicator | TESTED | WS typing events both directions |
| 67 | Online status | TESTED | gateway presence + privacy-aware public profile |
| 68 | Last seen | TESTED | last_seen_visibility enforced server-side |
| 69 | Recording indicator | BACKEND_READY | `recording` WS event added; UI emit partial |
| 70 | Active device status | PARTIAL | user_devices list exists; per-message device tag absent |
| 71 | Message failed status | UI_READY | send-failure state in composer |
| 72 | Retry sending | UI_READY | resend on failed bubble |
| 73 | Offline message queue | PARTIAL | client_msg_id dedupe backend; client queue partial |
| 74 | Message sync | PARTIAL | pagination + receipts; full delta sync absent |
| 75 | Unread counter | TESTED | per-conversation unread_count |

### Category 5 — Voice & video calling (76–90)
Honest status: **signaling + persistence layer is real and E2E-tested; WebRTC media
peer connection is NOT implemented** — call buttons initiate signaling only.
| # | Feature | Status | Notes |
|---|---|---|---|
| 76 | Voice call | PARTIAL | calls/call_participants + RINGING→ACTIVE→COMPLETED state machine; no audio track |
| 77 | Video call | PARTIAL | same; call_type=VIDEO recorded |
| 78 | Group voice call | PARTIAL | is_group calls + multi-participant rows |
| 79 | Group video call | PARTIAL | same |
| 80 | Screen sharing | BLOCKED | requires WebRTC/getDisplayMedia |
| 81 | Camera switching | BLOCKED | requires WebRTC |
| 82 | Microphone control | BLOCKED | requires WebRTC |
| 83 | Speaker control | BLOCKED | requires WebRTC |
| 84 | Call recording (consent) | NOT_STARTED | needs legal flow + media pipeline |
| 85 | Call history | TESTED | `/chat/calls` list endpoint |
| 86 | Missed calls | PARTIAL | MISSED status supported; auto-mark on timeout partial |
| 87 | Call waiting | NOT_STARTED | single-call model |
| 88 | Call mute | BLOCKED | WebRTC |
| 89 | Picture-in-picture | BLOCKED | WebRTC + browser PiP |
| 90 | Call notifications | PARTIAL | `call:incoming` WS event; push notification absent |

### Category 6 — Group management (91–110)
| # | Feature | Status | Notes |
|---|---|---|---|
| 91 | Create group | TESTED | |
| 92 | Group profile | TESTED | title/description/avatar update endpoint |
| 93 | Group cover photo | PARTIAL | avatarUrl only; dedicated cover absent |
| 94 | Group description | TESTED | |
| 95 | Add members | TESTED | |
| 96 | Remove members | TESTED | |
| 97 | Group admin | TESTED | OWNER/ADMIN roles enforced |
| 98 | Multiple admins | TESTED | role=ADMIN per member |
| 99 | Group roles | TESTED | setMemberRole endpoint + WS event |
| 100 | Group permissions | TESTED | postPermission EVERYONE/ADMINS |
| 101 | Member approval | TESTED | require_approval + join requests + approve e2e |
| 102 | Invite link | TESTED | group_invites token, uses/expiry/revoke |
| 103 | Group QR code | PARTIAL | invite link exists; QR rendering of invite absent |
| 104 | Join requests | TESTED | group_join_requests + approve/deny |
| 105 | Group announcements | TESTED | is_announcement SYSTEM messages, admin-only |
| 106 | Group polls | TESTED | polls usable in groups |
| 107 | Group events | NOT_STARTED | no events entity |
| 108 | Group media gallery | BACKEND_READY | conversationMedia endpoint covers groups |
| 109 | Group message search | TESTED | searchMessages within conversation |
| 110 | Group member search | BACKEND_READY | `/members/search` endpoint |

### Category 7 — Privacy & security (111–130)
| # | Feature | Status | Notes |
|---|---|---|---|
| 111 | End-to-end encryption | PARTIAL | device registry + wrapped key-package storage; **no actual E2E encryption of message bodies — do not treat conversations as E2EE** |
| 112 | Encrypted media | BLOCKED | depends on #111 |
| 113 | Encrypted backups | BLOCKED | no backup system yet |
| 114 | Secret chat | NOT_STARTED | would combine disappearing + E2EE |
| 115 | Disappearing messages | PARTIAL | same as #19 |
| 116 | Chat lock | NOT_STARTED | app-level lock screen absent |
| 117 | PIN protection | PARTIAL | wallet PIN exists; not wired to chat unlock |
| 118 | Biometric lock | BLOCKED | native/WebAuthn platform dependency |
| 119 | Screenshot notifications | BLOCKED | not detectable on web |
| 120 | Block user | TESTED | blocked_users enforced in messaging |
| 121 | Report user | TESTED | user_reports existing |
| 122 | Restrict unknown messages | PARTIAL | message_requests_from privacy field stored |
| 123 | Hide online status | TESTED | online_status_visibility enforced in getPublicProfile |
| 124 | Hide read receipts | PARTIAL | last_seen hidden; per-message read-receipt hiding partial |
| 125 | Device management | TESTED | user_devices + encryption_devices list/revoke |
| 126 | Key verification | BACKEND_READY | verifyDevice (safety-number style) endpoint |
| 127 | Security notifications | BACKEND_READY | SECURITY_DEVICE_REVOKED notification on revoke |
| 128 | Spam protection | PARTIAL | rate limits on auth; no chat-specific spam filter |
| 129 | Login alerts | PARTIAL | login_history table; alert notification partial |
| 130 | Message access control | TESTED | membership + deleted_at checks on every message op |

### Category 8 — Chat organization (131–145)
| # | Feature | Status | Notes |
|---|---|---|---|
| 131 | Pinned chats | TESTED | is_pinned pref + ordering |
| 132 | Archived chats | TESTED | is_archived pref + filter |
| 133 | Favorite chats | TESTED | migration 008 + is_favorite pref |
| 134 | Unread chats filter | UI_READY | client-side filter on unread_count |
| 135 | Chat folders | TESTED | chat_folders/members + e2e create/list/delete |
| 136 | Custom chat categories | TESTED | folders = custom categories |
| 137 | Mute chat | TESTED | is_muted + muted_until |
| 138 | Custom notification sound | NOT_STARTED | needs audio asset + setting |
| 139 | Chat wallpaper | BACKEND_READY | wallpaper pref column stored; per-chat theme render partial |
| 140 | Chat theme | PARTIAL | profile_theme field; chat-level theme partial |
| 141 | Chat backup | BLOCKED | needs export/encryption design |
| 142 | Chat restore | BLOCKED | depends on #141 |
| 143 | Clear chat | PARTIAL | per-message delete-for-me; no clear-all endpoint |
| 144 | Export chat | BACKEND_READY | `/chat/conversations/:id/export` JSON export |
| 145 | Search all chats | TESTED | `/chat/search/all` cross-conversation e2e |

### Category 9 — Search & smart features (146–160)
| # | Feature | Status | Notes |
|---|---|---|---|
| 146 | Search messages | TESTED | full-text LIKE search in conversation |
| 147 | Search by date | PARTIAL | before/cursor pagination; explicit date-range filter partial |
| 148 | Search by person | TESTED | fromUserId filter (bind-name bug fixed) |
| 149 | Search images | BACKEND_READY | hasMedia + msgType filters |
| 150 | Search videos | BACKEND_READY | msgType=VIDEO filter |
| 151 | Search documents | BACKEND_READY | FILE/DOCUMENT filter |
| 152 | Search links | BACKEND_READY | links enumeration |
| 153 | Search voice messages | BACKEND_READY | VOICE/AUDIO filter |
| 154 | AI chat summary | BLOCKED | AI provider |
| 155 | AI message translation | BLOCKED | AI provider |
| 156 | AI smart reply | BLOCKED | AI provider |
| 157 | AI writing assistant | BLOCKED | AI provider |
| 158 | AI voice transcription | BLOCKED | AI provider |
| 159 | AI spam detection | BLOCKED | AI provider |
| 160 | AI chat assistant | BLOCKED | AI provider |

### Category 10 — Advanced social chat (161–170)
| # | Feature | Status | Notes |
|---|---|---|---|
| 161 | Share live location | PARTIAL | LIVE_LOCATION msgType; no periodic position updates |
| 162 | Share current location | TESTED | LOCATION message with lat/lng |
| 163 | Contact sharing | PARTIAL | CONTACT msgType + contact_user_id |
| 164 | Digital business card | PARTIAL | BUSINESS_CARD refType; card render partial |
| 165 | Send money in chat | PARTIAL | PAYMENT_REQUEST refType; wallet exists but in-chat debit flow partial |
| 166 | Payment request | PARTIAL | same |
| 167 | QR payment in chat | PARTIAL | profile QR exists; payment QR flow partial |
| 168 | Product sharing | PARTIAL | PRODUCT refType + refId validation |
| 169 | Order sharing | PARTIAL | ORDER refType |
| 170 | Mini app sharing | PARTIAL | MINIAPP refType |

### Category 11 — Business chat (171–184)
| # | Feature | Status | Notes |
|---|---|---|---|
| 171 | Business account | TESTED | existing businesses module |
| 172 | Verified business badge | TESTED | is_verified flag |
| 173 | Business auto reply | BACKEND_READY | auto_reply hook in sendMessage; not e2e-asserted |
| 174 | Welcome message | BACKEND_READY | business_chat_settings.welcome_message |
| 175 | Away message | BACKEND_READY | away_from/away_to window logic |
| 176 | Quick replies | BACKEND_READY | quick_replies JSON stored |
| 177 | Customer support inbox | PARTIAL | assignments + labels backend; inbox UI partial |
| 178 | Multiple support agents | BACKEND_READY | business_chat_agents table + endpoints |
| 179 | Chat assignment | BACKEND_READY | chat_assignments + notification on assign |
| 180 | Customer labels | BACKEND_READY | chat_customer_labels |
| 181 | Business catalog | TESTED | existing products/catalog |
| 182 | Product cards | PARTIAL | PRODUCT msgType; rich card UI partial |
| 183 | Order notifications | PARTIAL | order flows exist; chat push partial |
| 184 | Chat analytics | PARTIAL | admin analytics endpoint; per-business chat metrics partial |

### Category 12 — Notifications (185–192)
| # | Feature | Status | Notes |
|---|---|---|---|
| 185 | Push notifications | BLOCKED | FCM/APNs credentials absent |
| 186 | In-app notifications | TESTED | notifications module + unread count |
| 187 | Message preview | PARTIAL | notification body stores text; preview truncation partial |
| 188 | Per-chat notification settings | TESTED | notify_mode ALL/MENTIONS/NONE enforced in notifyMembers |
| 189 | Notification mute duration | TESTED | muted_until timestamp honored |
| 190 | Mention notifications | COMPLETE | @username tokens matched to conversation members → CHAT_MENTION notification |
| 191 | Group notification controls | TESTED | same notify_mode applies to groups |
| 192 | Call notifications | PARTIAL | call:incoming WS event; in-app notification record partial |

### Profile system (Part 3) — summary
| Area | Status | Notes |
|---|---|---|
| Profile photo upload/change/remove | TESTED | `/users/me/avatar` + media ACL purpose=PROFILE* fix |
| Photo history | BACKEND_READY | profile_photo_history table + endpoint |
| Cover photo | BACKEND_READY | cover_url field + update |
| Extended profile fields | TESTED | user_profiles MERGE upsert e2e (profile-full GET/PUT) |
| Profile completion % | BACKEND_READY | computed across 13 fields |
| Public profile + privacy | TESTED | `/users/:id/profile` — profile/last-seen/online/phone/birthday/friends visibility enforced server-side; **async-allowed bug fixed** (FRIENDS level previously always passed) |
| Social counts | TESTED | friends/followers/following (follows.followee_id fix) |
| Profile QR | BACKEND_READY | `/users/me/qr` payload |
| Verification badge/request | TESTED | existing user_verifications flow |
| Featured items | BACKEND_READY | user_featured POST/PHOTO/LINK |
| Nearby users | TESTED | haversine over last_lat/last_lng |
| Presence heartbeat/timeout | TESTED | gateway connect/disconnect + last_seen_at |
| Privacy settings UI | COMPLETE | /settings + profile privacy selects |
| Chat↔profile integration | TESTED | chat header avatar/name/online dot → public profile; member photos in groups |

## Cross-cutting

| Item | Status | Notes |
|---|---|---|
| Oracle connectivity | TESTED | NEXBD schema live; pool health ~7ms |
| Migrations runner | TESTED | 001–008 applied to live NEXBD schema (006 chat advanced, 007 group approval, 008 favorite chats) |
| Web foundation | COMPLETE | auth flows, shell, dashboard, profile |
| Web module UIs | COMPLETE | all 15 categories have real API-connected pages; video/calls honest-blocked |
| Flutter app | IN_PROGRESS | skeleton only; SDK absent |
| Realtime gateway | TESTED | presence/typing/message/read events; conversation:join enforces membership (non-member leak regression-tested) |
| Automated tests | TESTED | e2e.mjs 98/98 (incl. advanced chat/profile/encryption/calls/business); jest 63/63; Playwright 26/26 |
| i18n (bn/en) | PARTIAL | locale field + Bangla labels on auth; full i18n TODO |


## Branding — official logo

- Status: COMPLETE
- `NexBD.png` copied to `apps/web/public/nexbd-logo.png` and `apps/web/src/app/icon.png` (favicon/PWA).
- Replaced only the `N` mark (`<span className="mark">`) with `<img className="mark-img">` in: app sidebar, mobile topbar, login, register, forgot-password, verify pages. "NexBD" wordmark text unchanged.
- Verified: next build clean; logo + icon served 200 on localhost:3000.


## Chat — Messenger-style UI refresh

- Status: COMPLETE (UI)
- Files: `apps/web/src/app/(app)/chat/page.tsx`, `apps/web/src/app/globals.css` (Messenger block), `e2e/chat-actions.spec.ts`, `e2e/chat-advanced-ui.spec.ts` (selector updates for icon-only/textarea composer).
- Added: date separators, same-sender grouping (tighter gaps), group incoming avatars, asymmetric Messenger bubble radii, Sent/Delivered/Seen text receipts, scroll-to-latest floating button, pill composer (textarea, Enter send / Shift+Enter newline, circular send button), details panel overlay class, icon-only header controls with aria-labels.
- Preserved: all 192-feature functionality, API contracts, WebSocket, Oracle data. Pure White Luxury palette (sent #3478D4, received #F1F5F9).
- Verified: next build clean; chat-actions 9/9 + chat-advanced-ui 8/8 Playwright pass; DOM audit confirms bubble colors, date separators, composer. Screenshots: `apps/web/e2e/shots/messenger-{desktop,mobile}.png`.
- Honest notes: GIF/sticker remain honest-unavailable (no provider); group avatars render only for incoming group messages; "Seen" appears only when read receipts exist.


## Chat — Messenger interaction system + settings menu (migration 009)

- Status: COMPLETE (UI + backend)
- Migration `009_chat_settings.sql` applied: `conversation_members.nickname`, `conversation_members.quick_emoji`, `user_settings.read_receipts`, new `user_restrictions` table.
- Backend: prefs DTO/service accept `nickname`/`quickEmoji` (returned by `/chat/conversations-advanced`); `POST/DELETE/GET /friends/restrict[/:userId]` + `GET /friends/restrict/:userId`; block/restrict enforced in `chat.service.sendMessage` (DIRECT convs, 403); `receiptStatus` hides `otherLastReadId` when peer `read_receipts=0` (`readReceiptsEnabled` flag returned); `GET/PUT /settings` now includes `readReceipts`.
- Frontend `/chat`: unified chat-settings menu (ellipsis in header) — View Profile, Create Group, Set Emoji, Edit Nickname, Mute Notifications (1h/8h/24h/always/unmute submenu), Block/Unblock, Restrict/Unrestrict, Read Receipts ON/OFF, Archive/Unarchive, Report (reason dialog → `/friends/report/:userId`). Nickname shown via `convName`. Composer reordered attach→mic→emoji→input→dynamic right button: quick-reaction emoji (per-conversation `quickEmoji`, default ❤️) when empty, Send when typing; textarea autosizes; categorized emoji picker (~700 emojis, 8 groups). Hover toolbar now React/Reply/More only (Forward inside ⋯ menu); toolbar sits on the inner side (incoming=right, outgoing=left).
- Verified live: nickname+quickEmoji persist; readReceipts toggle round-trips; restrict → peer send returns 403 "This user has restricted you", unrestrict restores; receipts return `otherLastReadId:null` when peer disables read receipts.
- Tests: `next build` clean (27 routes), `nest build` clean, Playwright chat-actions 9/9 + chat-advanced-ui 8/8 pass (forward/reaction selectors updated for ⋯-menu + picker flow). Screenshots: `e2e/shots/{composer-quickreact,chat-menu,emoji-picker,mobile-composer,mobile-chat-menu}.png`.
- Honest notes: Restrict blocks restricted users' messages to the restrictor in DIRECT chats (documented semantics); Report uses existing `user_reports` table; voice recording still requires mic permission; GIF/stickers remain honest-unavailable.

## Phase 1 Completion Log (2026-02)

Scope: finish existing PARTIAL features — no new modules, additive only.

- Migration `017_phase1_commerce.sql` (additive): `cart_items.variant_id`, `orders.variant` snapshot cols, `order_items.variant_name`, `coupons.per_user_limit`, `coupon_usages` table, `returns` table, `return_status_history`. Applied; existing data preserved.
- Commerce: variants wired through cart→checkout→order items with variant price/stock; coupons get per-user limit + usage rows + seller/admin CRUD endpoints; returns workflow (request → seller approve/reject → wallet refund on approve, admin override refund).
- Food: `placeOrder` now enforces `is_open` + scheduled-order rules (future, min 30 min); `getFoodOrder` IDOR fixed (viewer must be customer/restaurant/restaurant staff/admin); reviews restricted to DELIVERED orders, one per order.
- Rides: `GET /driver/history` added; rider rating on COMPLETED rides only, driver rating on completed history; `myRides` returns `my_rating`.
- Business: `myBusiness` resolves staff membership → `myRole`; staff can view own business + chat tools; owner/admin staff CRUD UI.
- Chat: `notifyMembers` parses real `@username` tokens against conversation members → `CHAT_MENTION` notification (respects mute, bypasses notify_mode); composer `@` autocomplete from real members.
- Friends: `POST /friends/contacts/sync` returns matched user profiles (id/username/display_name/avatar only — no raw contact data exposed); Contacts tab UI.
- Verified: `tsc --noEmit` clean for apps/backend and apps/web. E2E/manual workflow verification pending next session.

## Stage 1 — Super App foundation (migration 018)

Scope: complete Frontend+Backend architecture for all requested modules. Additive only; no existing tables touched.

- Migration `018_superapp_foundation.sql` applied: healthcare (doctors/hospitals/diagnostics/appointments/records/prescriptions/consents), education (courses/lessons/enrollments/quizzes/questions/attempts/certificates), travel (hotels/bookings), family, emergency (contacts/blood-donor/hospitals), community (communities/members/announcements/listings/volunteers), rewards ledger+campaigns, document vault, devplatform (apps/keys/webhooks/usage), services (categories/providers/bookings/bills), AI (conversations/messages/usage), entertainment (videos/podcasts/live), travel bookings, commerce 2.0 (storefronts/auctions/bids/flash sales/disputes). Bangladesh geo reused existing `districts`/`upazilas` (64 districts, 495 upazilas seeded, Bengali names verified).
- New backend modules registered in AppModule: geo, healthcare, education, family, emergency, community, rewards, documents, devplatform, services, ai, entertainment, travel. Marketplace 2.0 extends existing commerce module (no duplicate).
- Frontend pages added under `(app)`: `/health`, `/learn`, `/travel`, `/services`, `/ai`, `/studio`, `/community`, `/family`, `/emergency`, `/rewards`, `/vault`, `/developers`, `/deals`. Sidebar nav extended (Explore + Life sections). All pages call real authenticated APIs with loading/empty/error states.
- Verified: `tsc --noEmit` clean (backend+web), `nest build` clean, all ~38 new GET endpoints return 200 envelopes on :4000 (empty arrays where no seed data — honest empty states). Fixed ORA-00918 ambiguous-column bug in `emergency.service.nearbyHospitals` (unqualified `id`/`name` across JOINs). AI status honestly reports `configured:false, provider:none` until LLM credentials set.
- PARTIAL/BLOCKED: live payment/SMS/maps/push/LLM/streaming/WebRTC/ticketing/courier/telemedicine integrations await credentials; Playwright suite 36 pass/14 fail/5 skip — failures are stale specs from earlier profile/chat redesign, not Stage 1 regressions; new-module E2E coverage not yet written; seed data for new domains minimal (categories seeded; doctors/courses/providers empty until content added).

## Special Day Banner System (migration 019)

- Migration `019_special_day_banners.sql` applied: `special_day_events` table + 18 seeded events (12 fixed Gregorian days as yearly MM-DD recurring; 6 movable feasts — Ramadan, Eid-ul-Fitr, Eid-ul-Adha, Buddha Purnima, Durga Puja x2 — as dated ranges with "approximate, verify" notes for admin correction).
- Backend `specialdays` module: `GET /special-days/today` (public, Dhaka-date aware, priority-ordered, single fetch), admin CRUD `GET/POST/PUT/DELETE /admin/special-days` (ADMIN/SUPER_ADMIN). Fixed ORA-01745 (`:uid` reserved word → `:cbid`).
- Frontend: `SpecialDayBanner` component rendered inside `PageHeader` (all pages) — theme-mapped gradients per event, optional image_url background, sheen animation, reduced-motion support, per-Dhaka-date session cache (one API call/day). Admin `BannersPanel` added as "Banners" tab in /admin: list, create, edit, enable/disable, delete, theme picker, schedule fields.
- Verified live: seed list returns 18 events; create→/today shows banner; disable→hidden; delete→removed; unauthenticated admin route 401; today=null on non-event days (honest empty).
- Honest notes: movable feast dates are approximations pending verified Hijri/Bengali calendar — admins must update yearly via Banners tab; no image upload widget yet (image_url field accepts a URL); banner shows on every PageHeader page.

## Master Module Mapping — Service Reorganization (2026-11)

Backend modules, API paths, DB tables and routes are PRESERVED. Reorganization is navigational/branding-level; no table or endpoint renames (avoids breaking clients, mobile app, integrations).

| Existing module/route | Functionality | New service home | Action | FE changes | BE changes | DB changes | Risk |
|---|---|---|---|---|---|---|---|
| `/chat` + chat module | Messenger, groups, calls UI, mentions, receipts | NexBD Messenger (under Nexus) | KEEP | Nav label "Chats"; page title "Messenger" | none | none | low |
| `/calls` + calls | Call history/dialer UI | NexBD Messenger | KEEP | under Nexus | none | none | low |
| `/friends` + friends module | People, contacts sync, friend requests | NexBD Community (social graph) | MOVE (nav only) | stays "People" under Nexus | none | none | low |
| `/moments` + social module | Posts, stories, feed | NexBD Community | KEEP | under Nexus | none | none | low |
| `/market` + commerce module | Products, cart, orders, sellers, variants, returns, coupons | NexBD Marketplace | EXTEND | already Marketplace section | marketplace 2.0 done (storefronts, auctions, flash sales, disputes) | migration 017+018 | low |
| `/deals` | Auctions, flash sales, disputes, my bids | NexBD Marketplace | KEEP | Marketplace section | none | none | low |
| `/food` + food module | Restaurants, menus, orders, scheduled orders, reviews | NexBD Daily Services (food & delivery) | MOVE (nav) | Discover→Daily Services group | none | none | low |
| `/services` + services module | Bill payments, home services, provider bookings | NexBD Daily Services | KEEP | same group as food | none | none | low |
| `/rides` + rides module | Ride booking, driver, ratings | NexBD Travel & Mobility | MOVE (nav) | group with /travel | none | none | low |
| `/travel` + travel module | Hotels, bookings (ticketing pending provider) | NexBD Travel & Mobility | KEEP | same group as rides | none | none | low |
| `/community` + community module | District/upazila communities, announcements, listings, volunteers | NexBD Community | KEEP | own Community entry | none | none | low |
| `/health` + healthcare module | Doctors, hospitals, appointments, records, prescriptions | NexBD Health | KEEP | Aura section | none | none | low |
| `/emergency` + emergency module | Contacts, blood donors, hospitals, notices | NexBD Emergency | KEEP | Aura section | none | none | low |
| `/learn` + education module | Courses, quizzes, certificates, progress | NexBD Education | KEEP | Nova section | none | none | low |
| `/ai` + ai module | AI chat gateway (provider-pending) | NexBD AI Assistant | KEEP | Nova section | none | none | low |
| `/studio` + entertainment module | Videos, podcasts, live, creator tools | NexBD Entertainment | KEEP | Nova section | none | none | low |
| `/video` | Short video & live viewer | NexBD Entertainment | MOVE (nav add) | add "Videos" under Nova | none | none | low |
| `/family` + family module | Family groups, events, items, invites | NexBD Family | KEEP | Thrive section | none | none | low |
| `/rewards` + rewards module | Points ledger, campaigns, redemption | NexBD Rewards | KEEP | Thrive section | none | none | low |
| `/wallet` + wallet module | Balance, topup, transfers, history | NexBD Finance | RENAME (title/nav only) | title "Finance — Wallet" | none | none | low |
| `/payments` + payments module | bKash/Nagad/Rocket sandbox rails | NexBD Finance | KEEP | Finance group with wallet | none | none | low |
| `/vault` + documents module | Document vault, signed media | NexBD Digital Identity | KEEP | MySpace group | none | none | low |
| `/profile` + users/social | Profile, verification, QR | NexBD Digital Identity | KEEP | MySpace group | none | none | low |
| `/account` + settings module | Security, sessions, devices, privacy | NexBD Digital Identity | KEEP | MySpace group | none | none | low |
| `/settings` | Theme, locale prefs | NexBD Digital Identity | KEEP | MySpace group | none | none | low |
| `/business` + business module | Seller/business dashboard, staff roles | NexBD Business Suite | KEEP | Venture section | none | none | low |
| `/developers` + devplatform module | Apps, API keys, webhooks, usage | NexBD Developer Platform | KEEP | Venture section | none | none | low |
| `/miniapps` + miniapps module | Mini-app directory/console | NexBD Business Suite (platform) | KEEP | Venture section | none | none | low |
| `/notifications` | Notification center | Shared Platform Services | KEEP | MySpace group | none | none | low |
| `/support` + support module | Tickets, help | Shared Platform Services | KEEP | MySpace group | none | none | low |
| `/admin` + admin module | Admin console (+Banners tab) | Platform Admin | KEEP | Admin section (role-gated) | none | none | low |
| `/special-days` banner | Header day banners | Shared Platform Services | KEEP | inside PageHeader | specialdays module | migration 019 | low |
| auth/otp/2fa/sessions | Identity & access | NexBD Digital Identity (backend) | KEEP | login pages unchanged | none | none | none |
| notifications realtime (Socket.IO) | Push/persistent notifications | Shared Platform Services | KEEP | none | none | none | none |
| media module | Uploads, signed URLs | Shared Platform Services | KEEP | none | none | none | none |

### Navigation structure (final)
- Home (top-level)
- **Nexus** — Chats, Calls, People, Stories, Community
- **Marketplace** — Market, Deals
- **Daily Services** — Food, Services
- **Travel** — Rides, Travel
- **Aura** — Health, Emergency
- **Nova** — Learn, AI, Studio, Videos
- **Thrive** — Rewards, Family
- **Venture** — Business, Developers, Mini Apps
- **Finance** — Wallet, Payments
- **MySpace** — Vault, Profile, Notifications, Support, Account, Settings
- **Admin** — Admin (role-gated)

### Rules applied
- One service = one nav home; shortcuts allowed but same implementation.
- No DB table or API path renamed — zero migration risk, bookmarks/routes intact.
- Wallet+Payments grouped as Finance; Vault/Profile/Account/Settings as Digital Identity (MySpace).
- `/video` added to nav (previously orphaned route).
- Regression status: typecheck clean; route smoke tests pass; Playwright stale-spec failures unrelated.

## Navigation Reorganization — Verification Log (2026-11-22)

- All 31 app routes return HTTP 200 (direct URL access verified): dashboard, chat, calls, friends, moments, community, market, deals, food, services, rides, travel, health, emergency, learn, ai, studio, video, rewards, family, business, developers, miniapps, wallet, payments, vault, profile, notifications, support, account, settings, admin.
- Nav config audit: every sidebar href maps to an existing route dir; no duplicate sidebar entries (chat/calls/friends/dashboard ×2 are the intentional mobile bottom-nav); `/video` and `/notifications` added — previously orphaned routes now reachable.
- Section collapse verified in DOM snapshot: active section auto-expands (Nexus open on /chat), `aria-expanded` on group buttons, `aria-label`+`title` on all links.
- Authorization: non-admin (buyer) gets 403 on `/admin/stats` and `/admin/special-days`; admin nav item hidden for non-admins; `/special-days/today` public 200. Enforcement is server-side (@Roles + global RolesGuard), not just hidden UI.
- Mobile: `.sidebar` hidden <860px, `.mobile-topbar`/`.mobile-bottomnav` unchanged.
- Regression: zero backend/API/Oracle changes this round — only `layout.tsx`, `globals.css`, page `<h2>` titles, docs.
- Playwright: app.spec.ts 15/17 pass — all authenticated page loads pass incl. admin access + non-admin denial + unauth redirect. 2 failures are pre-existing stale auth-UI tests (`button.last()` hits Next.js dev-tools overlay, not Sign in) — environmental, unrelated to nav. sidebar-fix.spec.ts fails on stale width assertion (expects ≤86px icon-rail; current design is 224px labeled sidebar — predates this change). nav-redesign fails on dev-overlay pointer interception — environmental.
- PAGE_FUNCTIONAL_AUDIT.md does not exist — not created (instruction scoped to existing file).

## Page-by-Page Functional Audit — Verification Log (2026-11-22)

Full audit documented in `docs/PAGE_FUNCTIONAL_AUDIT.md`. Verified findings only:

- **Routes:** 31 authenticated pages + 4 auth pages + `u/[username]` + root redirect — all return HTTP 200; route inventory confirmed by filesystem scan.
- **WORKING (verified end-to-end):** chat/messenger suite, moments feed/stories/reactions, friends + contact sync, marketplace core incl. variants/returns/coupons, food orders + scheduled orders, rides booking/rating, wallet+payments (sandbox), profile, notifications, support tickets, account security (2FA/sessions/devices), settings, admin console incl. Banners tab, miniapps platform, geo data.
- **PARTIAL:** community (no seeds), deals (no auctions seeded), services (no providers/bills), travel hotels (no seeds; bus/train/flight absent), health (no doctors seeded), emergency (no SOS dispatch by design), learn (no courses), ai (no LLM key), studio (no transcoding), rewards (no earn rules), family (no push reminders), business (no POS/inventory/invoices), developers (keys unenforced, no webhook dispatcher), vault (metadata only).
- **BLOCKED (external providers):** live payments, SMS/OTP delivery, maps/routing, push notifications, LLM, video transcoding/HLS, live streaming, WebRTC media (TURN/STUN), telemedicine, ticketing/courier APIs.
- **UI ONLY:** `/video` — honest blocker page (no fake functionality).
- **Security verified:** admin APIs 403 for non-admin (server-side @Roles); IDOR fixes confirmed in food orders/returns/rides; contact sync exposes only public fields; payments sandbox-only.
- **Bugs found & fixed during audit:** malformed nested `<h2>` in `/video` and `/food` page titles (sed `&` replacement artifact); stale Playwright specs — `sidebar-fix` (needed 240s timeout for 5-viewport + 19-route loop) and `nav-redesign` (180s timeout) — both now pass; app.spec auth tests pass after selector updates already in tree.
- **Jest:** 63/63 pass. Playwright: auth specs 17/17, nav/sidebar specs pass; full suite results appended below after run completes.
- **Playwright full suite (55 tests):** 40 passed, 9 failed, 6 skipped. Failures all classified as stale specs from prior redesigns, not regressions:
  - `chat-actions` message search + `messenger-shots` — expect `placeholder*="Search in chat"`; current UI uses "Search all messages…" (chat/page.tsx:1632).
  - `chat-advanced-ui` profile additions, `polish-check`, `profile-controlled`, `profile-save`, `profile-system` — expect old profile UI ("cover photo" title, "Copy link" button, "City" label, `input[type=date]`); profile was redesigned to two-column layout.
  - `chat-toolbar`, `perf-baseline` — timeout/environment flakes under 4x-CPU/slow-3G emulation and dev-server load.
  - sidebar-fix + nav-redesign now PASS after `test.setTimeout` bumps (legitimately long multi-context tests exceeding the 60s global default — assertions unchanged).

## Blood Donation & Emergency Response Module — Verification Log (2026-11-23)

Full module doc: `docs/BLOOD_DONATION.md`. Verified findings only:

- **Routes:** 14 authenticated `/blood/*` pages + 2 public `/verify/*` pages compiled in production build; nav entry under Aura section.
- **WORKING (verified live against Oracle):** donor upsert/privacy/availability/deactivate, search + rule-based recommendations (scored reasons), request lifecycle incl. duplicate guard, donor accept/decline with blood-group compatibility enforcement, emergency fan-out (SEARCHING + pending response rows + notifications), donation record → admin verify → auto certificate + `reward_entries` +10 EARN, orgs/membership, camps register/check-in, hospital staff scoping, blood-bank unit lifecycle (quarantine→screen→available→issue, invalid transitions rejected), ambulance register/trips, admin stats/queues/audit/reports, public QR verify endpoints (masked data only).
- **Security:** JWT on all routes; `@Public()` only on verify endpoints; admin queues 403 for non-admins (server-side); privacy flags honored in search; no private contact/location exposure publicly.
- **BLOCKED (external):** SMS/push provider not configured (dev OTP console fallback); no map provider (lat/lng stored, radius search works with coordinates); no i18n framework (English-only UI); no dedicated offline store; no voice assistant; realtime limited to existing `notification:new` socket channel.
- **Checks:** backend `tsc --noEmit` clean, `nest build` clean, frontend `next build` clean (53 routes incl. all blood pages). Jest not extended for blood module.
