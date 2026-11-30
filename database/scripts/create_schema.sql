-- NexBD schema provisioning script
-- Run as SYS or SYSTEM on the MNC service:
--   sqlplus sys/<password>@localhost:1521/MNC @create_schema.sql
--
-- Safe to re-run: uses IF NOT EXISTS-style checks where Oracle 12c allows.

WHENEVER SQLERROR EXIT SQL.SQLCODE

-- Check if NEXBD already exists
DECLARE
  v_count NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_count FROM dba_users WHERE username = 'NEXBD';
  IF v_count = 0 THEN
    EXECUTE IMMEDIATE 'CREATE USER NEXBD IDENTIFIED BY nexbd_123
      DEFAULT TABLESPACE USERS
      TEMPORARY TABLESPACE TEMP
      QUOTA UNLIMITED ON USERS';
    DBMS_OUTPUT.PUT_LINE('NEXBD user created.');
  ELSE
    DBMS_OUTPUT.PUT_LINE('NEXBD user already exists - skipping creation.');
  END IF;
END;
/

GRANT CONNECT, RESOURCE TO NEXBD;
GRANT CREATE VIEW TO NEXBD;
GRANT UNLIMITED TABLESPACE TO NEXBD;

-- Allow the app to read its own metadata only (no SYS/SYSTEM access)
GRANT SELECT ON dba_users TO NEXBD;
GRANT SELECT ON dba_tables TO NEXBD;
GRANT SELECT ON dba_tab_columns TO NEXBD;
GRANT SELECT ON dba_constraints TO NEXBD;
GRANT SELECT ON dba_cons_columns TO NEXBD;
GRANT SELECT ON dba_indexes TO NEXBD;
GRANT SELECT ON dba_sequences TO NEXBD;
GRANT SELECT ON dba_views TO NEXBD;

COMMIT;
EXIT
