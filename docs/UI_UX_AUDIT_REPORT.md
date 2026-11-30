# NexBD UI/UX Audit Report — Batch 1 (Inventory + Design System)

**Date:** 2026-11-25 · **Method:** static source audit of all 55 routes, `globals.css` (1825 lines), `ui.tsx` (24 exports), `(app)/layout.tsx`, auth pages.

## Executive summary

The frontend is **already substantially consistent** — a real design system exists and ~75% of pages use the shared kit. This is a refinement project, not a rebuild. No new framework, tokens, or dependencies needed.

## Design system assessment — PASS with notes

| Area | Status | Notes |
|---|---|---|
| Color tokens | ✅ | Full `:root` palette — brand teal, navy, semantic, neutrals; dark theme via `prefers-color-scheme` |
| Typography | ✅ | `--font` stack incl. Noto Sans Bengali/Hind Siliguri; 7-step type scale |
| Spacing/radii/shadows/motion | ✅ | Tokens `--r-*`, `--shadow-*`, `--t-*`, `--ease` |
| Components | ✅ | `.btn` (5 variants), `.input`, `.card`, `.badge` (4 tones), `.tabs`, `.table`+`.table-wrap` (overflow-x), `.grid` helpers, `.page-header`/`.topbar` |
| React kit | ✅ | 24 exports covering loading/error/empty/modal/drawer/bottom-sheet/toast/skeleton/avatar |
| Responsive | ✅ | Breakpoints 1280/900/860/640px; grids use `auto-fit minmax` — mobile-first-ish |
| Accessibility | 🟡 | `:focus-visible` outline, `prefers-reduced-motion`, `role="alert"` on errors; **per-page audit pending** (labels, touch targets, aria) |
| Dead code | 🟡 | `ModulePlaceholder.tsx` unused — candidate for removal (verify no dynamic import first) |

## Findings by severity

### Medium
1. **Header convention split** — `PageHeader` component (~28 pages) vs raw `.topbar`/`.page-header` (~12 pages). Unify → `PageHeader` for consistent title/subtitle/actions.
2. **Custom-layout pages need individual responsive verification** — chat, calls, video, dashboard, explore, moments, profile, u/[username]. Can't be kit-ified; must verify at 320–1920px.

### Low
3. `u/[username]` public profile uses only Badge/Empty — possibly under-styled vs in-app profile.
4. 16 files with hardcoded hex — mostly banner gradients (intentional); per-file review only where they clash with tokens.
5. Inline styles everywhere (48 pages) — accepted codebase norm; no mass rewrite.

### Verified clean
- Auth pages: consistent `.auth-wrap`/`.auth-card` centered layout, labels, error-text, loading states.
- Error/loading/empty states: kit components used pervasively.
- `(app)/error.tsx`, `loading.tsx`, `global-error.tsx` added in stability phase.

## Batch plan (revised after audit)

- **Batch 1 ✅ done** — inventory + design audit (this doc pair)
- **Batch 2** — Header unification (`.topbar`→`PageHeader`, ~12 pages, mechanical, low-risk) + `ModulePlaceholder` dead-code check
- **Batch 3** — Module-by-module refinement, user-directed order (blood subpages next per established pattern)
- **Batch 4** — Custom-layout pages responsive verification (chat/calls/video/dashboard/moments/profile/u)
- **Batch 5** — Accessibility pass (focus, labels, touch targets, aria) + visual screenshot verification at 320/768/1280/1920

## Unverified (honest gaps)
- **No browser screenshots taken yet** — visual testing requires running app + browser automation; pages behind auth.
- Actual rendered alignment/spacing issues can only be confirmed visually — static audit finds *convention* issues, not pixel issues.
- Dark-mode contrast per-page not audited.
