# Phase 2B — Test Configuration

## Throttle config change (code, defaults preserved)
- New: `apps/backend/src/infrastructure/throttle.config.ts` — `throttleConfig()` reads `THROTTLE_LIMIT` / `THROTTLE_TTL_MS`, falls back to **production defaults 300 req / 60 000 ms** on absent/invalid values.
- `app.module.ts` `ThrottlerModule.forRootAsync` now calls `throttleConfig()` instead of hardcoded `{ ttl: 60_000, limit: 300 }`.
- New spec `throttle.config.spec.ts` — **3/3 PASS**, proves defaults unchanged (300/60000) and overrides/fallbacks behave.
- **Production `.env` untouched** — no THROTTLE_* vars set → prod runs exact previous behavior.

## Benchmark environment (controlled, local — NOT staging infra)
- Host: same dev machine. Backend :4000, Oracle `localhost:1521/MNC`, Redis absent (in-memory throttle storage).
- Test override used **only during benchmark**: `THROTTLE_LIMIT=100000 THROTTLE_TTL_MS=60000 node dist/main.js`.
- After benchmark, backend **restarted without overrides** → production 300/min restored and verified (health 200).
- Workload: `GET /api/health` only — read-only, no wallet/payment/blood writes, no real transactions possible. Simulated concurrent workers, no think time (worst-case saturation).
- Honest limitation: this is a **single-machine controlled test**, not isolated staging; results indicate local ceiling, not production capacity.

## Reproduce
```
cd apps/backend && npm run build
THROTTLE_LIMIT=100000 node dist/main.js &   # test instance
node loadtest.mjs <concurrency> 5000        # per level
# restart without env vars for production behavior
```

## Rollback
- Code: `git checkout -- apps/backend/src/app.module.ts` + delete `throttle.config.ts`/`.spec.ts` (defaults logic is additive; prod behavior identical either way).
- Runtime: restart backend without THROTTLE_* env vars.
