-- Local only: the REG_OWNER account (db/docker-init/02_owner_account.sql) reads the owner views
-- the way a System owner would (db/grants/owner_views.sql).
GRANT SELECT ON R_V_REG_SUMMARY TO REG_OWNER;
GRANT SELECT ON R_V_REG_VALUE TO REG_OWNER;
