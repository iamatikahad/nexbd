# Backend Performance Report

## Verified this pass
- `nest build` clean; **88/88 jest tests pass** (9 suites, 221 s).
- Known issue: jest worker-exit warning (open handle in `api.integration.spec.ts`) — pre-existing; recommend `--detectOpenHandles` follow-up.

## Prior verified backend optimizations
- Blood module: N+1 queries removed across dashboard/organizations/camps/bloodbanks/donors/hospitals/recommendations; independent side-effects (audit log, stats refresh, notifications) run fire-and-forget with error swallowing — preserves ordering where required.
- AI module: SSE streaming path added; Ollama provider via OpenAI-compatible endpoint; system-prompt hardening.
- Oracle pool: `pool-config.ts` + spec — configurable sizing; no blind increase made.

## Audit notes (inspection, not yet refactored)
- Sequential `await` patterns remain in some multi-query service methods — each needs per-case review (transaction ordering risk); not blanket-parallelized per safety rules.
- No new indexes created; EXPLAIN PLAN infra exists but a fresh plan audit wasn't run this pass.
- Redis: disabled-by-default preserved; throttler fail-open/fail-closed/local-fallback policies tested (spec PASS).

## Not measured
- p50/p95/p99 latency, heap, event-loop delay — requires load harness; not run. No numbers invented.
