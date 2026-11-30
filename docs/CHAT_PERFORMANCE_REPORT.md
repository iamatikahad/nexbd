# Chat Performance & Bundle Optimization Report

**Date:** 2026-02-20 · **Scope:** `apps/web` `/chat` route (Next.js 15.5.29, prod build)
**Method:** identical `next build` conditions before/after; sizes from build output table.

## Baseline (before)
| Metric | Value |
|---|---|
| `/chat` route JS | 38.2 kB |
| `/chat` First Load JS | 176 kB |
| Shared First Load (all routes) | 103 kB |

## Bundle analysis findings
- `socket.io-client` (~12 kB in route chunk after minify+shared splitting) was **statically imported** at top of the 3,039-line client page — the only route using it, yet it sat in the critical path.
- `lucide-react` / `@heroicons/react` — tree-shaken via `optimizePackageImports`; no action needed.
- `qrcode` — only on `/blood/card`, `/friends`, `/profile`; already route-scoped.
- `src/lib/emojis.ts` — 12-line re-export; negligible.
- No duplicate deps found in `package.json` (8 runtime deps total).
- Remaining route weight is the page component itself (message list, polls, calls UI, details panel) — further splitting would require extracting sub-components; deferred as higher-risk.

## Change made
**File:** `apps/web/src/app/(app)/chat/page.tsx` (only file modified)
- `import { io, Socket }` → `import type { Socket }` + `await import('socket.io-client')` inside the existing socket `useEffect`.
- Socket creation + all ~20 event handlers wrapped in `.then(({ io }) => { ... })` with a `cancelled` flag; cleanup now `cancelled = true; socket?.disconnect(); socketRef.current = null`.
- All handlers, events, and logic **unchanged** — same emits, same queues, same reconnect behavior.

## After (measured, same build)
| Metric | Before | After | Δ |
|---|---|---|---|
| `/chat` route JS | 38.2 kB | 25.5 kB | **−12.7 kB (−33%)** |
| `/chat` First Load JS | 176 kB | 164 kB | **−12 kB (−7%)** |
| Shared First Load | 103 kB | 103 kB | 0 |

socket.io-client now ships as an async chunk fetched right after mount — off the render-critical path, still loaded before the user can meaningfully interact.

## Regression verification
- `next build` ✓ clean (54/54 routes, typecheck pass)
- Prod restart on :3000; smoke: `/chat` `/dashboard` `/blood` `/explore` `/wallet` → all 200; `/api/health` → 200
- Functional paths preserved by inspection: offline queue flush on `connect`, `message:*`/`typing`/`presence`/`call:*` handlers identical, all `socketRef.current?.emit` call sites unchanged (optional-chained).

## Risks / unverified
- **Small connect window:** socket object now exists ~one chunk-fetch later than before. Emits fired in that window (only possible via programmatic calls in the first ~100–300 ms) are dropped instead of buffered by socket.io. User-driven actions (selecting a conversation, typing) realistically occur after connect. Message *sending* uses REST (`apiFetch`), not the socket — unaffected.
- No browser-level E2E chat test run (no Playwright suite executed this session); socket reconnect under real network failure not re-tested.
- Route JS is still the largest in the app (25.5 kB) — the 3k-line page is the floor without component extraction.
