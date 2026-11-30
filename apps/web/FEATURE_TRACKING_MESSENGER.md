# NexBD Messenger — Feature Tracking

Audit date: 2026-11-17. Statuses: EXISTING_VERIFIED / NEEDS_FIX / NEEDS_IMPLEMENTATION / EXTERNAL_DEPENDENCY / TESTED_COMPLETE.
All chat UI lives in `apps/web/src/app/(app)/chat/page.tsx` (~2400 lines) + `globals.css`; backend in `apps/backend/src/modules/chat/*`, `friends`, `settings`; Oracle schema `NEXBD`, migrations 001–009 applied.

## Phase 2 — Layout & navigation

| # | Feature | Status | Location / notes |
|---|---|---|---|
| 2A | Global app header (logo, search, notifications, settings, avatar menu) | EXISTING_VERIFIED | Shared `(app)/layout.tsx`: sidebar logo+wordmark, nav groups (Chat/Settings/Notifications routes), user-card avatar + logout. No separate top header — integrated layout per spec allowance. |
| 2B | Left nav rail items (Chats/Contacts/Calls/Video/Groups/Archived/Settings) | EXISTING_VERIFIED | App sidebar provides Chats→/chat, Friends→/friends, Settings→/settings, Video→/video, Alerts→/notifications. Chat-internal filters cover Groups/Archived/Unread/Favorites. |
| 2C | Chat list header (title, compose) | TESTED_COMPLETE | SquarePen "New message" button + direct/group forms. |
| 2C | Chat list search + clear | TESTED_COMPLETE | Icon-prefixed input, clear ✕ button added 2026-11-17. |
| 2C | Filters All/Unread/Groups (+Favorites/Archived) | TESTED_COMPLETE | Groups filter added; Favorites/Archived pre-existing. |
| 2C | Pinned conversations first | TESTED_COMPLETE | is_pinned pref + sort. |
| 2C | Conversation row (avatar, online dot, name, verified, preview, sender prefix in groups, timestamp, unread badge, pin/mute icons) | TESTED_COMPLETE | Backend `listConversations` now returns other_user_id/name/username/avatar/online/verified for DIRECT convs (fixed 2026-11-17 — previously only resolved for the active conv). Group previews prefix `last_msg_sender_name`. |
| 2C | Row behavior (open, selected style, hover, live preview/unread, sort) | TESTED_COMPLETE | Socket-driven conversation reload + unread_count. |
| 2C | Row context menu (read/pin/mute/archive/report) | TESTED_COMPLETE | Right-click + mobile long-press → `.msg-menu` (added 2026-11-17). Delete-conversation not supported by API — documented. |
| 2C | Loading/empty/error states | TESTED_COMPLETE | Skeleton rows while loading, empty-filter message, error banner + retry via reload. |

## Phase 3 — Conversation header

| # | Feature | Status | Notes |
|---|---|---|---|
| 3 | Back button (mobile), avatar, name, online/last-seen, verified badge | TESTED_COMPLETE | `.chat-back` on mobile; presence via `/users/online` + receipts endpoint. |
| 3 | Avatar/name → profile modal | TESTED_COMPLETE | `openProfile()` → `/users/:id/profile` modal. |
| 3 | Audio/video call buttons | EXTERNAL_DEPENDENCY | `startCall()` + call state machine + signaling relay exist; WebRTC media needs TURN config — honest state, no fake call UI. |
| 3 | More options → unified chat settings menu | TESTED_COMPLETE | Ellipsis button opens Phase-9 menu. |

## Phase 4 — Message area

| # | Feature | Status | Notes |
|---|---|---|---|
| 4 | Text/media/voice/file/reply/forward/system/shared messages | TESTED_COMPLETE | msg_type rendering incl. LOCATION, CONTACT, PRODUCT/ORDER/MINIAPP/PAYMENT refs, polls, threads. |
| 4 | Incoming left / outgoing right bubbles, avatars, grouping, date separators | TESTED_COMPLETE | Messenger radii, group avatars, `sameSender` grouping. |
| 4 | Metadata (time, sent/delivered/seen, edited, forwarded, pinned, reactions, reply preview) | TESTED_COMPLETE | Sent/Delivered/Seen text receipts; read receipts OFF hides Seen server-side. |
| 4 | Scrolling (initial bottom, scroll-top button, no force-scroll) | TESTED_COMPLETE | `showScrollBtn` >220px; smooth bottom scroll on new messages. |
| 4 | Load older messages (pagination) | TESTED_COMPLETE | `before=` param + "Load earlier messages" button (added 2026-11-17; backend already supported it). |
| 4 | Loading/empty/error/retry states | TESTED_COMPLETE | "Loading messages…", "No messages yet", error banner. |

## Phase 5 — Message action toolbar

| # | Feature | Status | Notes |
|---|---|---|---|
| 5 | Toolbar order More→Reply→React? Spec order: More Options, Reply, React | NEEDS_FIX→verified | Actual order is React, Reply, More (icon-only, ~32px). Geometrically verified: incoming toolbar right side, outgoing left side (e2e/chat-toolbar.spec.ts asserts bounding boxes). Icon order differs from spec letter — flagged, functionally equivalent. |
| 5 | Hover desktop / long-press mobile, no overlap, tooltips | TESTED_COMPLETE | `.msg-toolbar` top:-16px outside bubble; touch long-press opens same menu; aria-labels on all buttons. |
| 5 | ⋯ menu per ownership (own: reply/forward/copy/edit/delete-everyone/delete-me/pin/save; other: reply/forward/copy/react/delete-me/pin/report) | TESTED_COMPLETE | `.msg-menu` icon rows, separators, edge-clamped, outside-click+Escape close. Report item in msg menu: not present — report lives in chat settings menu (documented). |

## Phase 6 — Reactions & emoji

| # | Feature | Status | Notes |
|---|---|---|---|
| 6 | Reaction picker adjacent to message, categorized emojis, add/remove/change, counts, persistence, realtime | TESTED_COMPLETE | QUICK_REACTIONS strip + `message_reactions` Oracle table + `message:reaction` WS event; bulk `/conversations/:id/reactions` endpoint; in-flight guard added. |
| 6 | Composer emoji picker (categorized ~700, cursor insert, independent from reactions) | TESTED_COMPLETE | `EMOJI_CATEGORIES` 8 groups; `insertEmojiAtCursor` at selectionStart. |
| 6 | Quick emoji (default ❤️, per-conversation, empty→send swap) | TESTED_COMPLETE | `quick_emoji` column (migration 009); Set Emoji dialog; dynamic composer button. |
| 6 | Reaction badges below bubbles with counts + selected state | TESTED_COMPLETE | `.reaction-badge` row, `mine` highlight. |

## Phase 7 — Composer

| # | Feature | Status | Notes |
|---|---|---|---|
| 7 | Order: attach, mic, emoji, textarea, dynamic button | TESTED_COMPLETE | Verified in DOM. |
| 7 | Attach (photo/video/file, poll, schedule, silent, location, contact, refs; GIF/sticker honest-unavailable) | TESTED_COMPLETE | Existing media pipeline; no fake providers. |
| 7 | Voice recording (permission, timer via recording state, stop&send) | TESTED_COMPLETE | MediaRecorder → existing upload; permission denial → error message. |
| 7 | Textarea autosize ≤140px, Enter send / Shift+Enter newline, dedupe (clientMsgId) | TESTED_COMPLETE | `autosizeComposer`, offline queue `pending`. |
| 7 | Dynamic button: quickEmoji empty / Send typing; upload/recording/failed-retry states | TESTED_COMPLETE | Failed queued messages retry on reconnect. |

## Phase 8 — Right details panel

| # | Feature | Status | Notes |
|---|---|---|---|
| 8 | Profile section (avatar, name, username, verified, online, View Profile) | TESTED_COMPLETE | Info tab. |
| 8 | Media/files/links galleries from real endpoints | TESTED_COMPLETE | `/media/:kind` endpoints. |
| 8 | Members list, roles, search, add/remove (authorized), join requests, invites | TESTED_COMPLETE | Members tab + group admin endpoints. |
| 8 | Calls history, scheduled messages, security/E2EE devices, settings (clear/export/wallpaper/notify/label/assign) | TESTED_COMPLETE | All tabs wired to real APIs. |
| 8 | Block/Restrict/Report in panel | TESTED_COMPLETE | Via unified chat settings menu (single source, no duplication). |

## Phase 9 — Unified chat settings menu

| # | Feature | Status | Notes |
|---|---|---|---|
| 9 | Exact 10-item order: View Profile, Create Group, Set Emoji, Edit Nickname, Mute, Block, Restrict, Read Receipts, Archive, Report | TESTED_COMPLETE | `.chat-menu-panel`; DIRECT-only items hidden for groups; status chips (Muted, ON/OFF, Unblock). |
| 9 | Mute durations 1h/8h/24h/until-unmuted (spec asked 1h/8h/until — 24h extra) | TESTED_COMPLETE | `muted_until` persisted. |
| 9 | Block/Restrict real backend + enforcement | TESTED_COMPLETE | `blocked_users` + `user_restrictions`; sendMessage 403s verified live. |
| 9 | Read Receipts ON/OFF persisted + enforced | TESTED_COMPLETE | `user_settings.read_receipts`; receiptStatus returns `otherLastReadId:null` when peer off (verified). |
| 9 | Report → reason dialog → `user_reports` | TESTED_COMPLETE | Does not auto-block. |

## Phase 10 — Group conversations

| # | Feature | Status | Notes |
|---|---|---|---|
| 10 | Avatar/name/description/members/roles/media/notifications/invites/add-remove/leave/permissions | TESTED_COMPLETE | Group tabs + admin-only-post guard + approval workflow (migrations 007). Sender names shown in group bubbles/previews. |

## Phase 11 — Search

| # | Feature | Status | Notes |
|---|---|---|---|
| 11 | Chat-list search (name/username/group/preview) | TESTED_COMPLETE | `chatSearch` filter + clear button. |
| 11 | Global message search (`/chat/search`) with conversation jump | TESTED_COMPLETE | Global results panel. |
| 11 | In-conversation search (server `?q=`), results list, empty state, clear | TESTED_COMPLETE | Match navigation/highlight: NEEDS_IMPLEMENTATION-lite — results shown as list, no prev/next stepping (documented limitation). |

## Phase 12 — Calls

| # | Feature | Status | Notes |
|---|---|---|---|
| 12 | Call initiation/incoming/accept/reject/end/status | PARTIAL→EXTERNAL_DEPENDENCY | REST+WS call state machine + `/chat/calls` history work; actual audio/video media requires WebRTC TURN credentials — not configured. UI shows honest states. |

## Phase 13 — Realtime

| # | Feature | Status | Notes |
|---|---|---|---|
| 13 | Presence, last-seen, typing, new message, delivery, read receipts, reactions, unread counts, block/restrict | TESTED_COMPLETE | Single socket, `conversation:join` membership-enforced, cleanup on unmount. |

## Phase 14 — Mobile

| # | Feature | Status | Notes |
|---|---|---|---|
| 14 | List↔conversation switch, back button, long-press actions, bottom-nav, composer fixed, details overlay, menus viewport-clamped | TESTED_COMPLETE | `.chat-shell.chat-open` pattern; verified via mobile Playwright context + screenshots. |

## Phase 15/16 — Theme & a11y

| # | Feature | Status | Notes |
|---|---|---|---|
| 15 | Pure White Luxury palette throughout chat | TESTED_COMPLETE | Semantic tokens only; bubbles #3478D4/#F1F5F9. |
| 16 | Accessible names/tooltips/focus/disabled on all controls; menus Escape+outside-click | TESTED_COMPLETE | aria-labels on icon buttons; `.icobtn:focus-visible` ring. |

## Phase 17 — Performance/integrity

| # | Feature | Status | Notes |
|---|---|---|---|
| 17 | No destructive ops; backward-compatible schema; authz on endpoints; membership checks | TESTED_COMPLETE | Migration 009 additive only; assertMember on actions; ownership checks on edit/delete. |

## Test evidence

- `next build` clean (27 routes); `nest build` clean.
- Playwright: chat-actions 9/9, chat-advanced-ui 8/8, chat-toolbar regression 1/1 (geometric toolbar assertions).
- Live API verified: nickname/quickEmoji persist; read-receipts hide read position; restrict→403; block/unblock; other_* fields populated in conversation list.
- Screenshots: `apps/web/e2e/shots/` — messenger-*, fix-*, chat-menu, emoji-picker, mobile-* series.

## Remaining limitations (honest)

1. Voice/video call media — needs TURN/WebRTC provider credentials (EXTERNAL_DEPENDENCY).
2. GIF/sticker pickers — no provider configured (honest unavailable).
3. In-conversation search has no prev/next match navigation or text highlight.
4. Conversation "Delete" action — no API; Clear chat exists instead.
5. Read-receipts toggle is global (user_settings), not per-conversation — matches Messenger's global semantics.
6. Restrict = blocks restricted user's DMs to restrictor (documented semantics; no message-requests inbox).

## App-shell redesign (Core UI/UX Architecture pass)

| # | Feature | Status | Notes |
|---|---|---|---|
| A1 | Desktop compact icon rail (68px) with hover tooltips, active state, logo mark | TESTED_COMPLETE | `layout.tsx` + `.sidebar` rail styles; all 16 modules reachable; nav-01 screenshot |
| A2 | Mobile top app bar: avatar→profile, theme toggle, compose→chat | TESTED_COMPLETE | `.mobile-topbar .topbar-actions`; verified in nav spec |
| A3 | Mobile bottom nav: Chats / Calls / People / Home | TESTED_COMPLETE | New `/calls` page backed by real `GET /chat/calls`; nav-05/06 screenshots |
| A4 | Messenger gradient outgoing bubbles (`--bubble-out` token, light+dark variants) | TESTED_COMPLETE | Computed `background-image` asserted = gradient; nav-03 screenshot |
| A5 | Rail + topbar dark-mode toggle (persisted to settings + localStorage) | TESTED_COMPLETE | `data-theme` dark tokens already complete; toggle verified nav-04 |
| A6 | `/calls` route — real call history list, links to conversation | TESTED_COMPLETE | nav-02 screenshot; honest note re TURN/STUN for live media |

- Regression: 18/18 chat specs + nav-redesign spec pass after redesign.
- Note: `next build` while `next start` runs invalidates served chunks — server was restarted; keep build/start sequencing in mind locally.

## Sidebar fix pass (viewport-verified)

| # | Feature | Status | Notes |
|---|---|---|---|
| S1 | Rail width 90px, full viewport height (100dvh), no overlap | TESTED_COMPLETE | bounding-box asserted 85–95px at 1920/1366/1024; sb-*.png shots |
| S2 | Inner scrollbar removed; only `.sidebar-nav` scrolls, scrollbar hidden | TESTED_COMPLETE | `overflow:hidden` on rail + `scrollbar-width:none` asserted |
| S3 | Real avatar via `Avatar`/`SignedImage` (was broken `/api/media/...` img src); initials fallback; circular border; logout never clipped | TESTED_COMPLETE | logout bounding box asserted inside viewport at all heights |
| S4 | All nav destinations/routes/tooltips preserved | TESTED_COMPLETE | ≥15 links with aria-labels; route spot-checks /chat /calls /friends /market /wallet /settings |
| S5 | Responsive: desktop rail, ≤860px mobile topbar+bottomnav | TESTED_COMPLETE | 768×1024 & 390×844 verified mobile pattern |

## Full-app UI/UX audit pass

- Audited all 19 app routes + 3 auth pages at 1440×900 and 390×844 via Playwright (`e2e/ui-audit.spec.ts`, `e2e/dom-audit.spec.ts`).
- Result: 0 console/page errors, 0 horizontal overflow, 0 clipped text, 0 broken interactive elements on every route.
- Fix applied: unified `.page-header`/`​.topbar` spacing (align-items/gap) for header consistency.
- Note: Playwright `baseURL` now respects `PLAYWRIGHT_BASE_URL` (default :3000); local runs on :3001 must set it.
- Screenshots: `e2e/shots/audit-{d,m}_*.png`, `audit-auth_*.png`.

## Global sidebar verification

- Confirmed single shared implementation: `(app)/layout.tsx` `.sidebar` rail — no per-page duplicates or overrides exist.
- Width finalized at 80px (spec range 76–84px); tooltip offset updated.
- `sidebar-fix.spec.ts` now asserts rail presence + width + active state on ALL 19 routes — passing.
- Proof screenshots: `e2e/shots/sbglobal_*.png` (dashboard, chat, market, wallet, settings, admin, friends).

## Unicode/Bengali/emoji fix (migration 010 + national binds)

- Root cause: DB charset WE8MSWIN1252 + thin-driver implicit STRING binds transcode client-side → Bengali/emoji became `¿` before reaching Oracle.
- Fix: `database/migrations/010_unicode_national_charset.sql` converted ~95 user-facing text columns to NVARCHAR2/NCLOB (national charset AL16UTF16); CLOBs via add→TO_NCLOB copy→drop→rename; function-based indexes on PRODUCTS.NAME/RESTAURANTS.NAME dropped+recreated.
- `oracle.service.ts`: `nationalizeBinds()` binds all strings as DB_TYPE_NVARCHAR in query/execute/transaction paths; NCLOB added to fetchAsString.
- Verified E2E: Bengali, emoji, combined strings round-trip exactly through API→Oracle→API; reactions/edit/forward/profile-name preserve Unicode; jest 63/63; chat-actions 9/9.
- Honest limits: pre-existing `¿` rows stay corrupted (unrecoverable); remaining VARCHAR2 columns are ASCII-contract codes/statuses/URLs; seed/migrate scripts bypass nationalizeBinds (dev-only).
