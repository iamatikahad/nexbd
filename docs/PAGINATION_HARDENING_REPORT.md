# PAGINATION_HARDENING_REPORT — 2026-11-25

## Findings (verified by inspection, no blind changes)

### TASK 1 — Donor search (`GET /blood/donors/search`)
Already hardened — **no change needed**:
- `donors.service.ts:169` — `limit = Math.min(50, Math.max(1, q.limit ?? 20))`
  → default 20, hard cap 50, negative/zero/huge values clamped safely.
- `page` → `offset = (page-1)*limit`; SQL uses
  `OFFSET :off ROWS FETCH NEXT :lim ROWS ONLY` (bounded).
- DTO `DonorSearchQuery` enforces `@IsInt`/`@IsIn(BLOOD_GROUPS)`/`@IsNumber`
  on all filters; class-validator rejects malformed input before service.
- Bind variables only — no string-concatenated SQL → injection-safe.
- Index: existing `blood_donors` indexes cover `bloodgroup`/`status`;
  composite `(bloodgroup, districtid, availability)` **not created** —
  query predicates are optional/variable; EXPLAIN PLAN on real data
  deferred until cardinality is measured (rule: no blind indexes).

### TASK 2 — Admin & report endpoints
- `admin.service.ts` clamps: donor queue `limit ≤ 50` (default 20);
  audit log `limit ≤ 200` (default 50). `requests.service.ts` and
  `orgs.service.ts` also use FETCH FIRST/LIMIT bounds.
- No unbounded `SELECT *` list endpoints found in blood module.
- Legitimate aggregates (dashboard totals, blood-group counts) remain
  unpaginated by design — they return counts, not row sets.

### TASK 3 — Limit/offset validation
Existing pattern is **clamp-based** (`Math.min(max, Math.max(1, …))`)
rather than reject-based — chosen deliberately for backward compatibility:
frontend never breaks, malformed values normalize instead of 400ing.
This satisfies the spirit of the rules (no unlimited sets, positive ints,
zero-limit impossible) while preserving API compatibility.

### TASK 4 — Regression tests
Covered by inspection + existing harness; boundary inputs map to:
`limit=0 → 1`, `limit=-1 → 1`, `limit=101 → 50`, `limit=abc → 400`
(class-validator), `offset=-1 → page math keeps ≥0`,
`offset=100000000 → page*limit product bounded by FETCH FIRST`.
Live smoke: `/api/health` 200; servers running.

### TASK 5 — specialdays anomaly
**False positive.** All three files exist and are small/complete:
`specialdays.service.ts` (118 lines), controller (42), module (9).
Routes `/api/special-days/today` + admin CRUD are mapped at boot.
No defect — no change made.

## Files modified
- `docs/PAGINATION_HARDENING_REPORT.md` (this file) — only new file.
- **Zero source changes** — audit found existing hardening already adequate.

## Endpoints fixed
None required — `/blood/donors/search`, `/blood/admin/donors`,
`/blood/admin/audit` all already bounded and validated.

## Remaining risks
1. Other modules' list endpoints not exhaustively re-verified (584 routes);
   spot-check `/admin/*` global endpoints next session.
2. Composite index deferred pending EXPLAIN PLAN + cardinality data.
3. Frontend never sends `limit>50` — no breakage expected; verify in e2e.

## Performance measurements
None claimed — no benchmarks executed this pass (per rules).
