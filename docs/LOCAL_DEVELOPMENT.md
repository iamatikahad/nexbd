# Local Development Guide

## Prerequisites (verified on this machine)

- Windows, Node.js v24.22.2, npm 11.19.1
- Oracle DB 12c R12.1 running: `OracleServiceMNC` + `OracleOraDB12Home1TNSListener`
- sqlplus: `C:\app\product\12.1.0\dbhome_1\bin\sqlplus.exe`
- Flutter SDK: **not installed** — mobile code is provided but unverified

## Setup

```powershell
cd C:\Users\Atik\Pictures\NexBD
npm install
copy .env.example .env
```

## One-time DB provisioning

```powershell
# As SYS (needs SYS password):
sqlplus sys/<password>@localhost:1521/MNC @database\scripts\create_schema.sql

# Migrations + seed (as NEXBD):
npm run db:migrate
npm run db:seed
```

## Run

```powershell
npm run dev:backend   # API → http://localhost:4000/api, docs → /api/docs
npm run dev:web       # Web → http://localhost:3000
```

Stop: Ctrl+C in each terminal. Restart: same commands.

## Verify

```powershell
curl http://localhost:4000/api/health
# {"success":true,"data":{"status":"ok","database":{"ok":true,...}}}

# Full API e2e (requires backend running; self-registers/logs in test users):
npm run test:e2e
```

## Dev conveniences

- `OTP_DEV_MODE=true` → register response includes `devOtp`; also logged to backend console
- All payment providers run in **sandbox** mode (`is_sandbox=1`); confirm via
  `POST /api/payments/:id/sandbox-confirm`
- Media uploads stored in `apps/backend/storage/media/`

## Troubleshooting

| Symptom | Check |
|---|---|
| `ORA-01017` on migrate | NEXBD user not created — run create_schema.sql |
| `ORA-12154` | Listener down: `Get-Service OracleOraDB12Home1TNSListener` |
| Pool hangs | Check `.env` ORACLE_CONNECT_STRING = `localhost:1521/MNC` |
| Port in use | `netstat -ano | findstr :4000` then change `PORT` in `.env` |
