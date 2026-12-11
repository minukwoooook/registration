-- Company DB only: the ADMIN list view R_V_ADMIN over the company role tables. The auth adapter
-- (backend/app/auth/adapter.py) reads R_V_ADMIN.USER_ID and compares it with R_V_HR_USER.USER_ID
-- (the portal user ID); ADMIN is whoever has ROLE_ID 'SYSTEM_ADMIN'. ADMINs are then managed in
-- the company role tables.
--
-- Order: run this BEFORE deploying the backend that reads R_V_ADMIN (it replaced the old table
-- R_TMP_ADMIN). Without the view every request fails (ORA-00942).
-- Rollback: redeploy the previous backend; it reads R_TMP_ADMIN, which this file leaves as is.
--
-- Run the steps one by one by hand, in the app schema.

-- 1. Checks before applying. Stop if any of them fails.

-- 1a. SINGLE_ID is the portal user ID: every ADMIN below must be found in R_V_HR_USER,
--     with the same case. A row with HR_USER_ID null cannot log in as ADMIN.
SELECT a.SINGLE_ID, u.USER_ID AS HR_USER_ID, u.USER_NAME
  FROM SDPUSER.TN_CF_USER a
  JOIN SDPUSER.TN_CF_USER_ROLE b ON a.USER_ID = b.USER_ID
  LEFT JOIN R_V_HR_USER u ON u.USER_ID = a.SINGLE_ID
 WHERE b.ROLE_ID = 'SYSTEM_ADMIN'
 ORDER BY a.SINGLE_ID;

-- 1b. Compare with today's ADMINs (old table R_TMP_ADMIN). Rows here lose ADMIN after the switch.
SELECT t.USER_ID FROM R_TMP_ADMIN t
 WHERE NOT EXISTS (
       SELECT 1 FROM SDPUSER.TN_CF_USER a
         JOIN SDPUSER.TN_CF_USER_ROLE b ON a.USER_ID = b.USER_ID
        WHERE b.ROLE_ID = 'SYSTEM_ADMIN' AND a.SINGLE_ID = t.USER_ID);

-- 1c. The app schema needs SELECT on both tables granted directly to it, not through a
--     role (a view cannot use role grants; step 2 then fails with ORA-01031).
--     Ask the SDPUSER owner if missing:
--       GRANT SELECT ON SDPUSER.TN_CF_USER TO <app schema>;
--       GRANT SELECT ON SDPUSER.TN_CF_USER_ROLE TO <app schema>;
SELECT TABLE_NAME, PRIVILEGE FROM USER_TAB_PRIVS
 WHERE OWNER = 'SDPUSER' AND TABLE_NAME IN ('TN_CF_USER', 'TN_CF_USER_ROLE');

-- 1d. The check runs on every API request. Indexes on TN_CF_USER(SINGLE_ID) and
--     TN_CF_USER_ROLE(USER_ID, ROLE_ID) keep it fast.
SELECT TABLE_NAME, INDEX_NAME, COLUMN_NAME, COLUMN_POSITION FROM ALL_IND_COLUMNS
 WHERE TABLE_OWNER = 'SDPUSER' AND TABLE_NAME IN ('TN_CF_USER', 'TN_CF_USER_ROLE')
 ORDER BY TABLE_NAME, INDEX_NAME, COLUMN_POSITION;

-- 2. The view. The adapter only asks whether a USER_ID row exists, so a user with the
--    role twice is still one ADMIN.
CREATE OR REPLACE VIEW R_V_ADMIN (USER_ID) AS
  SELECT a.SINGLE_ID
    FROM SDPUSER.TN_CF_USER a
    JOIN SDPUSER.TN_CF_USER_ROLE b ON a.USER_ID = b.USER_ID
   WHERE b.ROLE_ID = 'SYSTEM_ADMIN';

-- 3. Check: the ADMINs of 1a.
SELECT DISTINCT USER_ID FROM R_V_ADMIN ORDER BY USER_ID;

-- 4. Deploy the backend. Open the app as one of the ADMINs (ADMIN menu shows) and as a PM
--    (no ADMIN menu).

-- 5. When the new backend has worked for a while, drop the old table:
--      DROP TABLE R_TMP_ADMIN;
