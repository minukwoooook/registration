-- Runs once when the XE volume is created (gvenzl entrypoint, as SYS).
-- REG_E2E is the dedicated schema for the Playwright scenarios (P9zy), so an E2E run never
-- resets the local REG schema. Same rights as REG_TEST (01_test_schema.sql).
-- On an existing volume, apply it once by hand:
--   docker compose exec -T oracle sqlplus -s / as sysdba < db/docker-init/04_e2e_schema.sql
ALTER SESSION SET CONTAINER = XEPDB1;
CREATE USER REG_E2E IDENTIFIED BY reg_e2e QUOTA UNLIMITED ON USERS;
GRANT CONNECT, RESOURCE, CREATE VIEW TO REG_E2E;

-- Sync Query targets (03_sync_target.sql)
GRANT SELECT, INSERT, UPDATE, DELETE ON REG_SYNC_T.SYNC_REG TO REG_E2E;
GRANT SELECT, INSERT, UPDATE, DELETE ON REG_SYNC_T.SYNC_ITEM TO REG_E2E;
GRANT SELECT, INSERT, UPDATE, DELETE ON REG_SYNC_T.R_LEGACY TO REG_E2E;
GRANT SELECT, INSERT, UPDATE, DELETE ON REG_SYNC_T.SYNC_REG_V TO REG_E2E;
