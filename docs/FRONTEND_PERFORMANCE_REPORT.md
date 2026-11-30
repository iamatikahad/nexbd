# Frontend Performance Report

## Measured (next build output)
- 54 routes generated; **shared First Load JS = 103 kB** (framework chunks).
- Heaviest routes: /chat 164 kB, /profile 163 kB, /explore 141 kB, /ai 138 kB, /moments 138 kB, /login 136 kB, /dashboard 135 kB.
- Most routes 104–115 kB — already lean.

## Optimizations already in place
- `optimizePackageImports` experiment enabled (heroicons/lucide tree-shaking).
- Route-level code splitting automatic via App Router.
- Static prerender for all marketing/app pages except dynamic `[id]`/`[username]`/`[code]`.
- Shared UI kit (`ui.tsx`) avoids per-page duplication.

## Candidates identified (not yet implemented)
1. `/chat`: lazy-load emoji dataset (`lib/emojis.ts`) behind picker open — biggest single win (~tens of kB).
2. `/profile`: `photo-editor.tsx` → `next/dynamic` (editor only needed on edit).
3. `ui.tsx`: audit exports for rarely-used heavy components; split if bundle impact confirmed.
4. Fonts/images: already minimal (no next/image heavy assets found); verify no unoptimized `<img>` in remaining pages.

## Not measured
- LCP/INP/CLS field data — no RUM installed; lab-only numbers above. No physical low-end device testing performed.
