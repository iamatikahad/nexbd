# Frontend Stability Report — Error Boundaries & Runtime Stability

**Date:** 2026-02-20 · **Scope:** apps/web (Next.js 15.5.29, App Router)
**Verification:** `next build` clean (54 routes), prod server restarted, smoke checks passed.

## Findings

### Before
- **Zero error boundaries** — no `error.tsx` / `global-error.tsx` / `not-found.tsx` anywhere in `src/app`.
- A single client-side render exception crashed the entire page to Next's generic "Application error" screen (observed live on `/blood` earlier this session — caused by a nonexistent `Icon` name).
- No route-level `loading.tsx` — pages relied entirely on per-component inline loading states.
- API layer (`lib/api.ts`) was already sound: `ApiRequestError` with status/message, single 401→refresh→retry cycle (no infinite loop), AbortController timeout, graceful 5xx/network handling. **No changes needed.**

### After (changes made)
| File | Purpose |
|---|---|
| `apps/web/src/app/global-error.tsx` | Root boundary — catches failures even if root layout crashes; renders standalone HTML with Try-again reset |
| `apps/web/src/app/(app)/error.tsx` | Route-group boundary — one page failure no longer takes down the app shell/nav; card-styled, preserves design tokens |
| `apps/web/src/app/(app)/loading.tsx` | Route-level loading spinner (inline `@keyframes spin`, no `.spinner` class existed in globals.css) |

Auth pages (`/login`, `/register`) sit outside `(app)` so they get `global-error.tsx` coverage only — acceptable; they have no shared shell to preserve.

## API error handling audit (lib/api.ts)
- 400/403/404/429/500 → surfaced as `ApiRequestError` with status + server message — consistent.
- 401 → one silent token refresh + retry; failure redirects to login. No retry storms.
- Network failure / timeout → error thrown, no silent swallow.
- Server error details not leaked to UI beyond status/message string.

## Tests executed
- `npm run build -w apps/web` → ✓ compiled, 54/54 static pages generated
- Restarted prod server on :3000; smoke: `/dashboard` 200, `/blood` 200, `/chat` 200, `/api/health` 200

## Remaining risks / unverified
- Error boundaries verified by build + smoke only — no browser-level forced-crash test performed.
- Individual page-level `loading.tsx`/empty states not added for all 55 pages; most pages already have inline loading/empty UI (e.g., `.empty-state` class used throughout).
- `not-found.tsx` still absent — unknown routes fall back to Next default 404 (cosmetic only).
