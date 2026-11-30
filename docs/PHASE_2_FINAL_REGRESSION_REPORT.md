# Phase 2 — Final Regression Report

## Changes made this phase
| File | Change |
|---|---|
| `apps/web/src/app/(app)/chat/page.tsx` | Emoji data lazy-loaded via dynamic `import()` on picker open |
| `apps/web/src/app/(app)/profile/page.tsx` | `PhotoEditor` → `next/dynamic` (ssr:false) |
| `docs/PHASE_2_*.md` | 7 new reports (additive) |

No backend, Oracle schema, Redis config, migrations, or dependency manifests modified.

## Verification
| Check | Result |
|---|---|
| `apps/web` `tsc --noEmit` | PASS |
| `apps/web` `next build` | PASS — 54 routes |
| `apps/backend` `nest build` | PASS (unchanged) |
| `apps/backend` `jest` | 88/88 PASS |
| `api.integration.spec.ts --detectOpenHandles` | 19/19 PASS, no leak reported |
| `scripts/explain-plan.mjs` | Ran vs live Oracle — 8/10 plans captured, 2 script-SQL errors found |
| Load test | Ran — throttler (300/min/IP) correctly returned 429s; no 5xx |

## Bundle delta
- /chat First Load JS: 164 → 160 kB; /profile: 163 → 164 kB (editor deferred to async chunk); shared: 103 kB unchanged.

## Known issues / unverified
- `explain-plan.mjs` donorSearch + walletTxns queries reference non-existent columns (script drift) — needs fix before those paths are auditable.
- Redis: no server available — integration untested (fallback paths spec-verified).
- True capacity/load numbers blocked by single-IP throttler cap — need distributed load to measure.
- Flutter: static audit only; no build/device test.
- Jest open-handle warning: intermittent, not reproduced under `--detectOpenHandles`.

## Rollback
- Frontend: `git checkout -- 'apps/web/src/app/(app)/chat/page.tsx' 'apps/web/src/app/(app)/profile/page.tsx'`
- Docs: delete `docs/PHASE_2_*.md`
- No data/schema/config changes exist to roll back.
