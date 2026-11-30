# LOCAL_SETUP — NexBD on localhost

## Prerequisites

- Node.js >= 20, npm >= 10
- Oracle Database reachable (any edition; XE/Free/Enterprise all fine)
  OR Oracle Instant Client for thick mode (optional — thin mode works)
- No Docker required for dev

## 1. Configure environment

```bash
cp .env.example .env
# edit .env — set ORACLE_PASSWORD and JWT secrets (generate long random strings)
```

Minimum required in `.env`:

```
ORACLE_USER=NEXBD
ORACLE_PASSWORD=<your-oracle-password>
ORACLE_CONNECT_STRING=<host>:<port>/<service>
JWT_ACCESS_SECRET=<random-64-chars>
JWT_REFRESH_SECRET=<random-64-chars>
OTP_DEV_MODE=true        # dev only — prints OTP to console
CORS_ORIGINS=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:4000/api
```

## 2. Install & migrate

```bash
npm install
npm run db:migrate     # applies database/migrations/*.sql in order
npm run db:seed        # optional demo data
```

## 3. Run

```bash
# Terminal 1 — backend (port 4000)
npm run dev:backend

# Terminal 2 — frontend (port 3000)
npm run dev:web
```

Production-style (what we verified):

```bash
npm run build -w apps/backend && npm run start -w apps/backend   # :4000
npm run build -w apps/web && npm run start -w apps/web           # :3000
```

## 4. URLs

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:4000/api |
| API docs (Swagger) | http://localhost:4000/api/docs |
| Health check | http://localhost:4000/api/health |

## 5. Verify

```bash
curl http://localhost:4000/api/health          # expect 200
npm run test:e2e                              # scripts/e2e.mjs smoke suite
```

## Troubleshooting

- **ORA- errors on boot** → check `ORACLE_CONNECT_STRING` and credentials;
  ensure the NEXBD schema exists and migrations ran.
- **OTP not arriving** → expected in dev; OTP is printed to backend console
  when `OTP_DEV_MODE=true`.
- **CORS errors** → `CORS_ORIGINS` must include the exact frontend origin.
- **Port busy** → `netstat -ano | findstr :3000` then `taskkill /PID <pid> /F`.
