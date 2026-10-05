-- Runs once when the XE volume is created (gvenzl entrypoint, as SYS).
-- REG_OWNER stands in for a System owner's account: it only reads the owner views
-- (db/dev/stub/003_owner_grants.sql grants them; erd.md 8).
ALTER SESSION SET CONTAINER = XEPDB1;
CREATE USER REG_OWNER IDENTIFIED BY reg_owner;
GRANT CREATE SESSION, CREATE SYNONYM TO REG_OWNER;
