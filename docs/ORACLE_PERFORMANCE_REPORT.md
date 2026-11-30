# Oracle Performance Report

## Status
- Oracle remains primary DB (`oracledb`, `OracleService`, pool config with spec).
- **No schema changes, no new indexes, no pool-size changes** this pass — per safety rules.

## Findings
- Blood module previously fixed confirmed N+1 patterns (verified via code inspection + live smoke tests).
- Existing EXPLAIN PLAN / observability infrastructure present in repo; a fresh plan capture across all 33+ modules was **not** executed this pass — listed as remaining work, not claimed.

## Remaining work
- Run EXPLAIN PLAN on top query paths (wallet ledger, chat history, blood search, market catalog) and capture into this doc with measurements.
- Check bind-variable usage on LIKE/search que
