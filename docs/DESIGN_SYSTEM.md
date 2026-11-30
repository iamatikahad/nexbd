# NexBD Design System

Single source of truth: `apps/web/src/app/globals.css` (tokens + component classes)
and `apps/web/src/components/ui.tsx` (React primitives).

## Identity

- **Brand**: deep emerald (`--brand #0e9f6e` → `--brand-dark #0a5c40`), Bangladesh-first.
- **Shell**: dark ink navigation rail (`--rail-bg #0f1a15`) on desktop; sticky top bar
  + bottom tab bar on mobile (`≤860px`).
- **Surfaces**: warm paper background `#f4f6f5`, white cards, 1px `#e2e9e5` borders,
  restrained shadows (`--shadow-1..3`).
- **Type**: system stack with Bengali fallbacks (`Segoe UI`, `Noto Sans Bengali`,
  `Hind Siliguri`). Scale `--fs-xs..2xl`; headings use `letter-spacing: -0.01em`,
  weight 750.
- **Radius**: `--r-sm 8 / --r-md 12 / --r-lg 16 / --r-xl 22 / --r-pill`.
- **Motion**: `--t-fast 120ms / --t-med 220ms`, `cubic-bezier(.2,.7,.3,1)`; all
  animation disabled under `prefers-reduced-motion`.

## Tokens

All colors/spacing/radii/shadows are CSS custom properties in `:root`. Semantic
colors: `--danger`, `--warn`, `--info`, `--success` with `-bg` tints. Badge tones:
`ok | warn | muted | danger | info`.

## Dark & auto themes

`html[data-theme='dark']` remaps every token (set via Settings → Theme, persisted
server-side in `/settings` and applied on app load). `data-theme='auto'` follows
`prefers-color-scheme`.

## Components (globals.css)

`.btn` (+ `.secondary .danger .ghost .sm .block`), `.input`, `.card` (+ `.flat`),
`.badge`, `.tabs`/`.tab`, `.table`/`.table-wrap`, `.grid.cols-2/3/4`, `.stat-grid`,
`.product-grid`/`.product-card`, `.story-row`/`.story`, `.post`, `.avatar`
(`.sm/.md/.lg/.xl`, `.ring`, `.online`), `.skeleton`, `.overlay`, `.modal`
(`.wide/.sm`, `.modal-head/.modal-body/.modal-foot`), `.drawer`, `.sheet`,
`.context-menu`, `.toast` (`.ok/.err/.warn`), `.empty-state`, `.progress`,
`.switch`, `.check-row`, `.page-header`, `.kbd`, utility classes (`.muted`,
`.row`, `.spread`, `.grow`, `.mt-*`, `.truncate`, …).

## React primitives (components/ui.tsx)

`Avatar` (initials + signed-media image + online dot), `Skeleton`,
`SkeletonCard`, `Empty`/`EmptyState`, `PageHeader`, `Modal`, `Drawer`,
`BottomSheet`, `ContextMenu`, `ToastProvider` + `toast()`, plus existing
`SignedImage`, `Spinner`, `ErrorBox`, `Field`, `Badge`, `Stat`, `Tabs`,
`fmtBdt`, `timeAgo`, `statusTone`.

## App shell ((app)/layout.tsx)

Dark rail with grouped nav (Home / Services / You / Admin), logo mark, user card
with logout. Mobile: top bar + 5-item bottom nav. `/chat` uses a list↔conversation
switch on mobile (`.chat-shell`, `.chat-back`).

## Rules

- Every interactive element must work or show an honest unavailable state.
- Loading → `Skeleton`/`Spinner`; empty → `EmptyState`; errors → `ErrorBox`/toast.
- No page-level horizontal overflow (verified by `e2e` layout audit).
- Module layouts: constrained reading width for feeds (`max-width: 720px` Moments),
  sidebar+content grids for Market/Food (`.market-shop`, `.food-detail` collapse
  to single column ≤860px).


## Official palette (Premium Teal + Deep Navy)

Light: primary `#087E78` / hover `#066B66` / active `#055B57`, soft teal `#E6F4F2`,
deep navy `#123B46` / `#194D59`, bg `#F7F9F8`, surface `#FFF`, text `#202B33`,
secondary `#718087`, muted `#929EA3`, border `#E5EBE9`, divider `#EDF0EF`,
hover `#F0F5F3`, selected `#E6F4F2`.
Semantic: success `#21865A`/`#E8F5EE`, warning `#D99526`/`#FFF5E5`,
error `#D64B4B`/`#FCECEC`, info `#3478B8`/`#EAF2FA`.

Dark: bg `#101A1D`, surface `#172428`, elevated `#203438`, text `#F1F6F5`,
secondary `#B8C9C7`, muted `#839795`, border `#2C4143`, divider `#263A3C`,
hover `#263D3F`, selected `#194844`, teal `#35B5A8`/`#48C5B8`, navy `#102B35`,
success `#54BD83`, warning `#E7B65D`, error `#F07878`, info `#72AEE5`.

Tokens live in `apps/web/src/app/globals.css` (`:root` + `[data-theme='dark']`
+ `[data-theme='auto']` under `prefers-color-scheme`). Semantic aliases:
`--primary`, `--primary-hover`, `--primary-active`, `--primary-soft`,
`--background`, `--foreground`, `--foreground-secondary`, `--border-color`,
`--divider-color`.

Theme: light/dark/auto, persisted server-side (`/settings`) and mirrored to
`localStorage('nexbd_theme')`; no-flash init script in root `layout.tsx`.

Icons: Lucide only via `apps/web/src/components/icons.tsx` (`Icon name=`).
Emoji remain only inside user content (reactions, message bodies).
