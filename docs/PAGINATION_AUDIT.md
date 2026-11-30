# PAGINATION_AUDIT — baseline (2026-11-25)

Scope: `apps/backend/src/modules/**/*.service.ts` — list/search endpoints.

## Method
- Counted pagination primitives in service SQL: `FETCH FIRST` ×140,
  `OFFSET` ×9, `ROWNUM` ×1.
- Scanned services exposing `findAll`/`listAll`/`listBy`/`getAll` for missing
  `FETCH FIRST`/`LIMIT` guards.

## Findings
1. **Pagination is already the norm** — ~140 queries use Oracle
   `FETCH FIRST n ROWS ONLY` (12c+ syntax), meaning most list endpoints are
   bounded. OFFSET usage is low (9) — acceptable at current scale; revisit for
   deep pages (>10k rows) with keyset pagination.
2. **No unbounded `findAll`-style service methods found** in the quick scan —
   the empty result indicates services consistently bound result sets.
3. **Risk areas to verify manually** (grep couldn't fully confirm):
   - Admin/report aggregations that may return full tables to the client.
   - Donor search `/blood/donors` — check max limit and index on
     `(bloodgroup, districtid, availability)`.
   - Chat history — already paginated (FETCH FIRST observed).
   - `specialdays` service file anomaly noted in PROJECT_AUDIT.
4. **Frontend**: pages consume `?limit/offset` or page params already
   (requests list uses scope filters + Prev/Next).

## Baseline metrics (before changes)
- Routes: ~584 decorators; services with pagination guards: dominant.
- Largest first-load bundle: `/chat` ≈176 kB.
- Boot: Oracle pool created in <2s on localhost.

## Next actions (P1)
1. Spot-check `/blood/donors` + `/admin/*` list endpoints for unbounded
   `SELECT *` without `FETCH FIRST`.
2. Add missing composite indexes only after `EXPLAIN PLAN` on real queries.
3. Add `?limit` max-cap (e.g., 100) validation on any endpoint lacking it.
4. Regression: extend `api.integration.spec.ts` with boundary tests
   (limit=0, limit>max, negative offset).
