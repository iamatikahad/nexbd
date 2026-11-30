# Regression Report

## Verification run
| Check | Result |
|---|---|
| `apps/web` `tsc --noEmit` | PASS (after ModulePlaceholder removal) |
| `apps/web` `next build` | PASS — 54 routes |
| `apps/backend` `nest build` | PASS |
| `apps/backend` `jest` | **88/88 PASS**, 9 suites |
| Route smoke (prior batches) | /blood/*, /wallet, /payments, /market, /business, /ai → 200 |

## Changes this pass
- Deleted: `apps/web/src/components/ModulePlaceholder.tsx` (verified 0 references).
- Added: 9 docs/*.md reports.

## Known non-blocking issue
- Jest: "worker process failed to exit gracefully" — open handle in integration spec; tests still pass. Recommend `--detectOpenHandles` follow-up.

## Unverified areas
- No Playwright/browser screenshots (auth-gated pages).
- Flutter/mobile app — not audited.
- No load/latency benchmarks (no harness); no device testing.
- Oracle EXPLAIN PLAN not re-run.

## Rollback
- `git checkout -- apps/web/src/components/ModulePlaceholder.tsx` restores deleted file (it was unused; removal is non-functional).
- Docs are additive only — safe to delete.
- No migrations, schema, env, or dependency manifests were modified.
