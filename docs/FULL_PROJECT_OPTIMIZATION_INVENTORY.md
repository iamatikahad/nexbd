# Full Project Optimization — Inventory

## Scope audited this pass
- **Frontend**: `apps/web/src` — 71 TS/TSX files, 54 routes (all static/dynamic pages), shared layout, `lib/` (api, text, emojis), `components/` (ui kit, icons, service-icons, solid-icons, photo-editor, SpecialDayBanner).
- **Backend**: `apps/backend/src` — NestJS modules (auth, users, wallet, rides, blood, chat, notifications, ai, payments, market, community, etc.), common guards/interceptors, Oracle pool, Redis infra.
- **Infra**: Oracle pool config, Redis throttler, helmet/compression, env config.
- **Mobile (Flutter)**: NOT audited — separate repo area, not inspected this pass. Reported as unverified, no claims made.

## Baseline measurements (measured)
- Web build: **54 routes**, shared First Load JS **103 kB**; largest routes: /chat 164 kB, /profile 163 kB, /ai 138 kB, /explore 141 kB, /moments 138 kB, /login 136 kB.
- Backend: **9 test suites / 88 tests — all PASS** (221 s). Note: one worker-exit warning (open handle in integration spec — pre-existing, logged for follow-up).
- TypeScript: web `tsc --noEmit` clean; backend `nest build` clean.

## Prior verified optimizations (this project history)
- Blood module: N+1 eliminated in dashboard/orgs/camps/bloodbanks/donors/hospitals; fire-and-forget side-effects (audit, stats, notifications); single-flight certificate verify; shared date/text helpers; AdminShell gating; duplicate `/requests/new` route consolidated.
- Wallet/Payments/Market: hardcoded color → CSS var (dark-mode bug fixed); card-in-card removed; Modal kit adoption; `timeAgoLocal` duplicate removed.
- AI page: dead `__test` UI removed; SSE streaming UI; Ollama local provider.
- This pass: `ModulePlaceholder.tsx` deleted (0 imports verified).

## Known remaining hotspots (not yet fixed — documented, not hidden)
- `/chat` 164 kB First Load — socket.io-client + emoji data; candidate for lazy emoji picker.
- `/profile` 163 kB — photo-editor + qrcode; candidate for dynamic import of editor.
- `ui.tsx` is a large shared kit imported app-wide — consider splitting rarely-used exports.
- Oracle EXPLAIN PLAN infra exists but no fresh plan audit was run this pass.
