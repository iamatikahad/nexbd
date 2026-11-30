# NexBD Frontend Page Inventory

**Date:** 2026-11-25 · **Frontend:** Next.js 15.5.29 App Router · **Total routes: 55 pages + 3 layouts**
**Audit method:** static source inspection (component-usage scan + spot reads). Visual/browser verification pending — see UI_UX_AUDIT_REPORT.md.

## Shared UI kit (`components/ui.tsx` — 24 exports)
`SignedImage, Spinner, ErrorBox, Empty, Field, Badge, Stat, Tabs, fmtBdt, timeAgo, statusTone, Avatar, Skeleton, SkeletonCard, EmptyState, PageHeader, Modal, Drawer, BottomSheet, ContextMenu, ToastProvider, toast, API_BASE`
Plus `icons.tsx` (central Icon MAP), `solid-icons.tsx`, `service-icons.tsx`, `photo-editor.tsx`, `ModulePlaceholder.tsx`, `SpecialDayBanner.tsx`.

## Design system (`app/globals.css`, 1825 lines)
CSS custom-property tokens (brand teal `#3478d4`, navy, semantic colors, neutrals, radii, shadows, type scale, spacing), `.btn/.input/.card/.badge/.tabs/.table/.grid/.page-header/.topbar` primitives, **dark mode** (`prefers-color-scheme`), **`prefers-reduced-motion`** support, responsive breakpoints at 1280/900/860/640px.

## Route inventory

### (app) route group — authenticated shell (`(app)/layout.tsx`)

| Route | Page | UI condition | Components | Status |
|---|---|---|---|---|
| `/dashboard` | Dashboard | Custom hero banner + grids | custom | ✅ modernized (banner/nav-dock) |
| `/explore` | Explore hub | Card grids | PageHeader | ✅ |
| `/chat` | Messenger | Full-screen custom (socket.io) | custom | ✅ optimized bundle; custom UI by design |
| `/calls` | Calls | Custom call UI | custom | ⚠️ verify |
| `/moments` | Stories/feed | Feed layout | kit | ⚠️ verify |
| `/profile` | Own profile | Tabs + cards | kit (no PageHeader) | ⚠️ verify |
| `/u/[username]` | Public profile | Minimal | Badge/Empty only | ⚠️ sparse — verify |
| `/account` | Account | Settings-like | kit, raw `.page-header`? | ⚠️ verify |
| `/settings` | Settings | Form lists | raw `.topbar` | ⚠️ header inconsistency |
| `/admin` | Admin dashboard | Tabs + tables | kit, raw header | ⚠️ verify |
| `/notifications` | Notifications | List | kit, raw header | ⚠️ verify |
| `/wallet` | Wallet/Finance | Tabs + ledger | kit, raw `.topbar` | ⚠️ verify |
| `/payments` | Payments | Tabs + tables | kit, raw header | ⚠️ verify |
| `/market` | Marketplace | Tabs + grids | kit, raw header | ⚠️ verify |
| `/deals` | Auctions/flash | Tabs + cards | PageHeader | ⚠️ verify |
| `/food` | Food delivery | Tabs | kit, raw header | ⚠️ verify |
| `/rides` | Ride hailing | Tabs | kit, raw header | ⚠️ verify |
| `/travel` | Travel/hotels | Search + bookings | PageHeader | ⚠️ verify |
| `/business` | Business tools | Tabs | kit, raw header | ⚠️ verify |
| `/community` | Community groups | Tabs + modals | PageHeader | ⚠️ verify |
| `/family` | Family space | Tabs + modals | PageHeader | ⚠️ verify |
| `/emergency` | Emergency/SOS | Tabs + modals | PageHeader | ⚠️ verify |
| `/rewards` | Loyalty points | Tabs + modals | PageHeader | ⚠️ verify |
| `/learn` | Education | Tabs + modals | PageHeader | ⚠️ verify |
| `/health` | Healthcare | Tabs + modals | PageHeader | ⚠️ verify |
| `/healthcare`* | (module) | — | — | n/a (backend module) |
| `/ai` | AI assistant | Chat-like | PageHeader | ⚠️ verify |
| `/studio` | Content studio | Tabs | PageHeader | ⚠️ verify |
| `/developers` | Dev platform | Tabs + modals | PageHeader | ⚠️ verify |
| `/miniapps` | Mini apps | Grid | kit, raw header | ⚠️ verify |
| `/services` | Local services | Tabs + modals | PageHeader | ⚠️ verify |
| `/support` | Help/support | Tickets | kit, raw header | ⚠️ verify |
| `/friends` | Friends/lists | Tabs | PageHeader | ⚠️ verify |
| `/video` | Video | Custom player/feed | custom | ⚠️ verify |
| `/vault` | Documents | Cards + modals | PageHeader | ⚠️ verify |
| `/blood` | Blood hub | Modernized dashboard | PageHeader | ✅ modernized |
| `/blood/donors` | Donor search | Filters + results | PageHeader | ⚠️ verify |
| `/blood/requests` + `/new` + `/[id]` | Requests | Lists/forms/detail | PageHeader | ⚠️ verify |
| `/blood/profile` | Donor profile | Form + tabs | PageHeader | ⚠️ verify |
| `/blood/history` | Donations | List + certs | PageHeader | ⚠️ verify |
| `/blood/organizations` | Orgs | Cards + modals | PageHeader | ⚠️ verify |
| `/blood/camps` | Camps | Cards + modals | PageHeader | ⚠️ verify |
| `/blood/hospitals` | Hospital portal | Staff UI | PageHeader | ⚠️ verify |
| `/blood/bloodbanks` | Blood banks | Inventory | PageHeader | ⚠️ verify |
| `/blood/ambulance` | Ambulance | Trips | PageHeader | ⚠️ verify |
| `/blood/card` | Donor card | QR card | PageHeader | ⚠️ verify |
| `/blood/admin` | Blood admin | Moderation | PageHeader | ⚠️ verify |

### (auth) route group — standalone auth layout

| Route | Page | Condition | Status |
|---|---|---|---|
| `/login` | Login | Centered card, brand | ⚠️ verify |
| `/register` | Register | Centered card | ⚠️ verify |
| `/forgot-password` | Reset | Centered card | ⚠️ verify |
| `/verify` | OTP verify | Centered card | ⚠️ verify |

### Root / public

| Route | Page | Condition | Status |
|---|---|---|---|
| `/` | Landing/redirect | — | ⚠️ verify |
| `/verify/blood/[code]` | Blood cert verify | Public badge page | ⚠️ verify |
| `/verify/cert/[code]` | Cert verify | Public badge page | ⚠️ verify |

### Cross-cutting components to audit
`(app)/layout.tsx` (shell/header/nav), `app/layout.tsx` (root/html), `ModulePlaceholder.tsx` (unused? verify), `SpecialDayBanner.tsx`, `photo-editor.tsx`, `error.tsx`/`loading.tsx`/`global-error.tsx` (added in stability phase).

## Preliminary findings (static audit)

1. **Two header conventions coexist**: `PageHeader` component (~28 pages) vs raw `.topbar`/`.page-header` markup (~12 pages: account, admin, business, food, market, miniapps, notifications, payments, rides, settings, support, wallet, profile). Cosmetic inconsistency — unify to `PageHeader`.
2. **48 pages use inline `style={{}}`** — codebase norm; acceptable but arbitrary values bypass tokens. No mass rewrite planned.
3. **16 files contain hardcoded hex colors** — mostly intentional brand/banner gradients; audit per-file before touching.
4. **Custom-layout pages** (chat, calls, video, dashboard, explore, moments, profile, u/[username]) intentionally diverge — need individual responsive checks, not kit-ification.
5. Design tokens, dark mode, reduced-motion, breakpoints already exist — **no new design system needed**, refinement only.
6. `ModulePlaceholder.tsx` — check usage; may be dead code.
