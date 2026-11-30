# UI/UX Batch 4 — Wallet, Payments & Market Report

## Routes discovered & inspected (4)
| Route | File | Tabs/sections | Result |
|---|---|---|---|
| `/wallet` | `wallet/page.tsx` | Overview / Send / Add money / History / PIN | Improved |
| `/payments` | `payments/page.tsx` | History / New payment / Refunds | Improved |
| `/market` | `market/page.tsx` | Shop / Wishlist / Cart / Orders / Seller Dashboard + product modal | Improved |
| `/business` | `business/page.tsx` | My Business / Directory / Ads / Analytics / Chat & Inbox | Improved |

No separate checkout/cart/payment-method routes exist — checkout lives inside `/market` cart tab; payment initiation inside `/payments`. `/miniapps` checked per instructions: **no clickable-div a11y defects found** (only `/community` and `/developers` have them — deferred to a later batch).

## Fixes applied

### wallet/page.tsx
- Loading state now keeps `PageHeader` visible (was bare `<Spinner/>`)
- Success notice badge → `tone="ok"`
- Send / Add money / Save PIN buttons → `btn primary` (main-CTA convention)

### payments/page.tsx
- Loading keeps header; notice badge `tone="ok"`; Initiate → `primary`
- **Removed card-in-card nesting**: history tab wrapped each payment `.card` inside an outer `.card` (double border/padding) → outer is now a plain container
- **Dark-mode fix**: sandbox panel hardcoded `background:#fff8e6` → `var(--warn-bg)` (theme token, correct in dark mode)

### market/page.tsx
- **A11y**: category list items and order list rows were mouse-only `<div onClick>` → added `role="button"`, `tabIndex={0}`, Enter/Space handlers
- Cart quantity `−`/`+` buttons got `aria-label`s; quantity span `aria-live="polite"`
- **Product detail modal converted** from hand-rolled overlay div to kit `<Modal wide>` — gains Escape-close, overlay-click close, `role="dialog"`, `aria-modal`, scroll-lock, consistent header/close button
- Loading state keeps header

### business/page.tsx
- Removed duplicated local `timeAgoLocal()` → shared `timeAgo` from ui kit (same output format, one less fork)

## Financial UX check (no logic touched)
- All amounts via `fmtBdt` (৳ formatting) — wallet balance card, txn amounts, payment amounts, cart totals, order totals, coupons, ad budgets ✓
- Transaction status via `statusTone` badges; signed amounts (+/−) with semantic colors in wallet history ✓
- Sandbox banners clearly labeled; PIN fields `type="password" inputMode="numeric"` ✓
- No calculation, API, or business-rule changes

## Verification
- `npx tsc --noEmit` — clean
- `npm run build` — clean, 54 routes; sizes unchanged (market 7.25 kB, payments 2.43 kB, wallet 2.22 kB, business 4.37 kB)
- Frontend restarted; `/wallet` `/payments` `/market` `/business` → all HTTP 200

## Not verified (honest)
- **No browser screenshots** — pages are auth-gated; Playwright visual pass still outstanding across the whole project
- Responsive verified by inspection: `.product-grid`/`.grid cols-2`/`.form-row` are responsive classes; cart/order columns stack via existing grid rules. No fixed-width layouts found in these pages.
- Interactive flows (send money, checkout, refund) not exercised live — would require authenticated session + real API calls; code paths unchanged.

## Outstanding
- `/community` and `/developers` have the same clickable-div a11y gap (out of this batch's scope)
- Wallet PIN tab: when no PIN is set, the first field is labeled "New PIN" but still writes to `currentPin` state — pre-existing logic quirk, flagged not fixed (touches auth-adjacent form semantics)
- `payments` history relies on inner cards rather than `.list-item` rows (intentional — rows contain action panels)
