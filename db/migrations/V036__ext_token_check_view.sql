-- P9zzw: the token check view for other Systems' REST APIs (erd.md 7, ADR-0051).
-- Only tokens valid now: not revoked, no expiry or expiring today or later (DB date; the company
-- DB server runs in KST), client in use, not LEGACY. No token text, cipher text or prefix.
-- Granted by hand per System (db/grants/ext_token_check.sql). Columns are a contract: add new
-- ones at the end.
-- Undo: DROP VIEW R_V_EXT_TOKEN_CHECK; (revoke the grants and drop the synonyms first)

CREATE OR REPLACE VIEW R_V_EXT_TOKEN_CHECK AS
SELECT t.TOKEN_HASH,
       t.TOKEN_ID,
       c.CLIENT_ID,
       c.CLIENT_TYPE,
       c.CLIENT_NAME,
       c.USER_ID,
       c.OWNER_ID,
       t.EXPIRES_ON
  FROM R_EXT_TOKEN t
  JOIN R_EXT_CLIENT c ON c.CLIENT_ID = t.CLIENT_ID
 WHERE t.REVOKED_AT IS NULL
   AND (t.EXPIRES_ON IS NULL OR t.EXPIRES_ON >= TRUNC(SYSDATE))
   AND c.USE_YN = 'Y'
   AND c.CLIENT_TYPE <> 'LEGACY';
