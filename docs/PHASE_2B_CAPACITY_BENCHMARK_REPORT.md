# Phase 2B — Controlled Capacity Benchmark Report

## Setup
See `PHASE_2B_TEST_CONFIGURATION.md`. Endpoint: `GET /api/health` (read-only). 5 s per level, concurrent workers, no think time. Throttle override: `THROTTLE_LIMIT=100000` (test only; prod 300/min restored after).

## Raw measurements (all 200 OK — zero 429/4xx/5xx/network errors at every level)

| Concurrent | Total req | OK | RPS | p50 ms | p95 ms | p99 ms |
|---|---|---|---|---|---|---|
| 1 | 2,496 | 2,496 | 499 | 1.6 | 3.8 | 5.7 |
| 5 | 3,535 | 3,535 | 707 | 6.0 | 13.1 | 16.3 |
| 10 | 4,862 | 4,862 | 972 | 9.4 | 15.0 | 20.0 |
| 25 | 4,807 | 4,807 | 961 | 17.0 | 61.6 | 88.7 |
| 50 | 4,123 | 4,123 | 825 | 19.4 | 182.6 | 444.4 |
| 100 | 2,882 | 2,882 | 576 | 30.9 | 629.0 | 698.3 |

## Analysis
- **Throughput peaks ~970 RPS at 10–25 concurrent**, then declines — classic saturation curve on a single Node process + Oracle health-check round-trip per request.
- p50 stays excellent (≤31 ms) even at 100 concurrent; **p95/p99 degrade sharply beyond 25** (629/698 ms at 100) — queueing, not errors.
- Zero failures at any level: no 5xx, no timeouts, no connection resets. The bottleneck is latency under saturation, not correctness.
- Health endpoint hits Oracle (`database.ok` check) per request — real DB round-trip included; results are conservative.

## What this does NOT show
- No write workloads, no auth/JWT path, no Socket.IO, no realistic think time — **not representative of real user mix**.
- Single machine, no Redis, dev hardware — **cannot support 10k–50k user claims**.
- CPU/RAM/heap/event-loop/Oracle-pool metrics not instrumented this run.

## Conclusion
Local API ceiling for trivial read traffic: **~1,000 RPS sustainable, latency acceptable to ~25 concurrent**; graceful degradation (no errors) to 100+. Real capacity requires staging hardware + representative workload.

## Rollback
- Throttle restored to prod defaults (verified). Code changes additive — see TEST_CONFIGURATION rollback.
