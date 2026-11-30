# Phase 2 — Load & Stress Test Report (Corrected)

Supersedes the earlier version of this report. See `PHASE_2_RATE_LIMIT_ANALYSIS.md` for full classification.

## Method
- Reproducible script: N concurrent workers looping `fetch('http://localhost:4000/api/health')` for D ms; buckets every response by HTTP status; records p50/p95/p99, RPS, network errors.
- **Simulated users only** — no registered sessions, single endpoint (`/api/health`), single source IP.

## Results — gradual levels (Mode A: production security unchanged)

| Concurrent | Duration | Total | 200 | 429 | Other 4xx | 5xx | Net err | p50 | p95 | p99 | RPS |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 5 s | 3,519 | 300 | 3,219 | 0 | 0 | 0 | 1.0 | 3.2 | 5.6 | 704 |
| 5 | 5 s | 7,914 | 0 | 7,914 | 0 | 0 | 0 | 2.5 | 7.2 | 12.2 | 1,583 |
| 10 | 5 s | 12,058 | 0 | 12,058 | 0 | 0 | 0 | 3.2 | 8.8 | 15.9 | 2,412 |
| 25 | 5 s | 9,548 | 0 | 9,548 | 0 | 0 | 0 | 11.3 | 27.0 | 41.0 | 1,910 |
| 50 | 5 s | 9,681 | 0 | 9,681 | 0 | 0 | 0 | 23.4 | 43.5 | 61.1 | 1,936 |
| 100 | 5 s | 11,208 | 0 | 11,208 | 0 | 0 | 0 | 40.1 | 67.7 | 103.0 | 2,242 |

(100-concurrent level run once; earlier 10 s runs at 20/100 concurrent showed identical all-429 pattern.)

## Key conclusions
1. **All errors were HTTP 429 rate-limit rejections — zero server errors.** The earlier "~29,000 errors" were throttler responses, not failures.
2. Global limit: **300 req/min/IP** (`app.module.ts`), in-memory storage (Redis disabled).
3. The API comfortably absorbs ~2,000+ rejected req/s per level with p99 ≤ 103 ms — the reject path is not a bottleneck.
4. Levels ≥5 ran in a saturated window (allowance consumed at level 1) — they measure rejection throughput, not app capacity. True capacity requires Mode B (see analysis report — not executed, needs approved test config).
5. CPU/RAM/heap/Oracle-pool/Redis metrics: not instrumented this pass; host stayed stable throughout (no crash, no OOM).

## Bottleneck classification
- Rate-limit rejection: YES — dominant, by design.
- Actual backend failure: NONE observed (0×5xx, 0 network errors).
- Database bottleneck: NOT reached — health endpoint is trivial; throttler fires before DB load matters.
- Load-generator bottleneck: single-IP cap makes high-concurrency levels meaningless for capacity — acknowledged.

## Rollback
- Read-only; no system changes.
