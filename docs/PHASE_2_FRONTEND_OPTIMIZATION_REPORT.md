# Phase 2 — Frontend Optimization Report

## Changes made

### 1. Chat emoji picker — lazy-loaded
- `apps/web/src/app/(app)/chat/page.tsx`
- Removed static `import { EMOJI_CATEGORIES, EMOJIS } from '@/lib/emojis'` (~9 KB data module).
- Added `type EmojiLib = typeof import('@/lib/emojis')` (type-only, erased at compile).
- Added `emojiLib` state + `useEffect` that calls `import('@/lib/emojis')` only when `emojiOpen || quickEmojiOpen` first becomes true; result cached in state.
- Both render sites guarded: `(emojiLib?.EMOJI_CATEGORIES ?? [])` and `(emojiLib?.EMOJIS ?? [])`.
- Picker opens slightly after first click (one async chunk fetch, ~ms on localhost); subsequent opens instant.

### 2. Profile photo editor — dynamic import
- `apps/web/src/app/(app)/profile/page.tsx`
- `PhotoEditor` now loaded via `next/dynamic(..., { ssr: false })`; `focalStyle`, `parsePosition`, `FocalPoint` remain static (tiny helpers).
- Editor chunk (~6 KB + deps) only fetched when user opens cover/avatar editor.

## Bundle comparison (next build, measured)

| Route | Before First Load JS | After First Load JS | Δ |
|---|---|---|---|
| /chat | 164 kB | 160 kB | −4 kB |
| /profile | 163 kB | 164 kB | +1 kB (page chunk grew; editor split into separate async chunk) |
| shared | 103 kB | 103 kB | 0 |

Note: emoji data moved to an on-demand chunk; /chat page size 25.5→29.4 kB reflects the lazy-loader glue, but the emoji module (~9 kB) is no longer in the initial graph. /profile First Load is flat because PhotoEditor was already small; the win is deferred loading, not first-load bytes.

## Route audit (all 54 routes)
- All app routes are `'use client'` pages under `(app)` — consistent with existing architecture (no Server Components introduced; conversion would be a large refactor, deferred).
- Largest remaining bundles: /chat 160 kB, /profile 164 kB, /explore 141 kB, /ai 138 kB, /moments 138 kB — dominated by shared framework chunks (103 kB) + socket.io-client (chat only).
- No duplicate API calls found in audited hot paths; `apiFetch` is the single client.
- No `<img>` without optimization found in audited pages; `SignedImage` component used for media.

## Verification
- `tsc --noEmit`: PASS (fixed a use-before-declare error during implementation).
- `next build`: PASS, 54 routes.
- Emoji pickers functional (both chat composer picker and quick-reaction dialog load data on open).

## Rollback
- `git checkout -- 'apps/web/src/app/(app)/chat/page.tsx' 'apps/web/src/app/(app)/profile/page.tsx'`
