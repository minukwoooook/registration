-- Template: give a System that opens its own REST API read access to the token check view
-- (erd.md 7, ADR-0051, docs/ext-token-check-guide.md).
-- Not applied by the migrator. Replace <CHECKER> (that System's account) and <APP> (our schema).

-- 1. As <APP>:
GRANT SELECT ON R_V_EXT_TOKEN_CHECK TO <CHECKER>;

-- 2. As <CHECKER> (needs CREATE SYNONYM), so the guide's SQL runs unqualified:
-- CREATE SYNONYM R_V_EXT_TOKEN_CHECK FOR <APP>.R_V_EXT_TOKEN_CHECK;

-- To take it back:
-- REVOKE SELECT ON R_V_EXT_TOKEN_CHECK FROM <CHECKER>;   (as <APP>)
-- DROP SYNONYM R_V_EXT_TOKEN_CHECK;                       (as <CHECKER>)
