-- Runs once when the XE volume is created (gvenzl entrypoint, as SYS).
-- REG_TEST is the dedicated schema for backend DB tests (D9).
ALTER SESSION SET CONTAINER = XEPDB1;
CREATE USER REG_TEST IDENTIFIED BY reg_test QUOTA UNLIMITED ON USERS;
GRANT CONNECT, RESOURCE, CREATE VIEW TO REG_TEST;
