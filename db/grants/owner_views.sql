-- Template: give a System owner's account read access to the owner views (erd.md 8, ADR-0015).
-- Not applied by the migrator. Replace <OWNER> (the owner's account) and <APP> (our schema).

-- 1. As <APP>:
GRANT SELECT ON R_V_REG_SUMMARY TO <OWNER>;
GRANT SELECT ON R_V_REG_VALUE TO <OWNER>;
GRANT SELECT ON R_V_REG_PROJECT_REVISION TO <OWNER>;

-- 2. As <OWNER> (needs CREATE SYNONYM), so the copied PIVOT SQL runs unqualified:
-- CREATE SYNONYM R_V_REG_SUMMARY FOR <APP>.R_V_REG_SUMMARY;
-- CREATE SYNONYM R_V_REG_VALUE FOR <APP>.R_V_REG_VALUE;
-- CREATE SYNONYM R_V_REG_PROJECT_REVISION FOR <APP>.R_V_REG_PROJECT_REVISION;
