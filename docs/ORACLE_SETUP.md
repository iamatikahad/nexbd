# Oracle Setup — NexBD on Oracle 12c R12.1

## Verified environment

- OracleServiceMNC: **Running**
- OracleOraDB12Home1TNSListener: **Running**
- Listener port **1521** confirmed listening
- Service name: **MNC** (connect string `localhost:1521/MNC`)
- `sqlplus` at `C:\app\product\12.1.0\dbhome_1\bin\sqlplus.exe`
- Connectivity test: `sqlplus NEXBD/nexbd_123@localhost:1521/MNC` → ORA-01017
  (service reachable; user did not exist yet at time of test)

## Create the NEXBD schema (one-time, requires SYS or SYSTEM)

```powershell
sqlplus sys/<SYS_PASSWORD>@localhost:1521/MNC @database\scripts\create_schema.sql
```

The script:
- Creates user `NEXBD` identified by `nexbd_123` (change before production)
- Default tablespace `USERS`, temp `TEMP`, quota unlimited
- Grants `CONNECT`, `RESOURCE`, `CREATE VIEW`, `UNLIMITED TABLESPACE`
- Grants read-only access to `DBA_*` dictionary views for health checks
- Is idempotent — safe to re-run; does NOT drop existing data

## Migrations

```powershell
npm run db:migrate     # applies database/migrations/*.sql in order
npm run db:migrate -- --status   # show applied/pending (via node database/scripts/migrate.js --status)
npm run db:seed        # permissions + role grants
```

- Migration history table: `SCHEMA_MIGRATIONS`
- Runner verifies `CURRENT_SCHEMA = NEXBD` and refuses otherwise
- Each migration runs in a transaction; plain SQL statements only (no PL/SQL blocks)

## Driver notes

- Package: `oracledb` (official node-oracledb), v6.x
- Default **Thin mode** — no Oracle Client libraries required
- Thick mode: set `ORACLE_CLIENT_LIB_DIR=C:\app\product\12.1.0\dbhome_1` in `.env`
- Node 24 compatible

## Never do

- Do not connect the app as SYS/SYSTEM/SYSDBA
- Do not modify SYS/SYSTEM objects
- Do not drop/recreate NEXBD once it has data
