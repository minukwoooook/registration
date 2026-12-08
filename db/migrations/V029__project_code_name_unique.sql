-- P9zzm: some products share a Project Code; the Project Code + NickName pair is unique, both
-- ignoring case and surrounding spaces (ADR-0044). Values are stored as typed.
-- Company DB: run company/005_project_code_name_duplicates.sql first (no rows = ready).
-- The owner views gain PROJECT_ID and PLM_CODE (R_V_REG_VALUE also PROJECT_NAME) at the end,
-- so owners can tell Projects with the same code apart. CREATE OR REPLACE keeps grants.
-- Apply this before deploying the backend and frontend: the old backend still works with it,
-- while the new backend against the old constraint turns a shared code into a 500.
-- Check first that the company constraint is named R_UK_PROJECT_CODE (USER_CONSTRAINTS).
-- Rollback, only while no two Projects share a code:
-- DROP INDEX R_UX_PROJECT_CODE_NAME; ALTER TABLE R_PROJECT ADD CONSTRAINT R_UK_PROJECT_CODE
-- UNIQUE (PROJECT_CODE); then re-run V018's R_V_REG_SUMMARY and V026's R_V_REG_VALUE.
-- Company DB: apply by hand.
ALTER TABLE R_PROJECT DROP CONSTRAINT R_UK_PROJECT_CODE DROP INDEX;

CREATE UNIQUE INDEX R_UX_PROJECT_CODE_NAME
  ON R_PROJECT (UPPER(TRIM(PROJECT_CODE)), UPPER(TRIM(PROJECT_NAME)));

CREATE OR REPLACE VIEW R_V_REG_SUMMARY AS
SELECT s.SYSTEM_CODE,
       s.SYSTEM_GROUP,
       p.PROJECT_CODE,
       p.PROJECT_NAME,
       p.PRODUCT_TYPE_CODE AS PRODUCT_TYPE,
       rv.REVISION_NAME,
       p.PRA_DATE,
       r.SUPPORT_START,
       NVL(r.SUPPORT_END, p.PRA_DATE) AS SUPPORT_END_EFF,
       r.STATUS,
       r.MISSING_CNT,
       v.VERSION_NO,
       r.ORIGIN,
       h.STATUS AS HEALTH_STATUS,
       r.CREATED_BY,
       GREATEST(
         r.CREATED_AT,
         NVL((SELECT MAX(e.CHANGED_AT) FROM R_REG_EVENT_HIST e WHERE e.REG_ID = r.REG_ID),
             r.CREATED_AT),
         NVL((SELECT MAX(vh.CHANGED_AT) FROM R_REG_VALUE_HIST vh WHERE vh.REG_ID = r.REG_ID),
             r.CREATED_AT)
       ) AS UPDATED_AT,
       p.PROJECT_ID,
       p.PLM_CODE
  FROM R_REGISTRATION r
  JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = r.SYSTEM_ID
  JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = r.SYS_VERSION_ID
  JOIN R_PROJECT p ON p.PROJECT_ID = r.PROJECT_ID
  LEFT JOIN R_PROJECT_REVISION rv ON rv.REVISION_ID = r.REVISION_ID
  LEFT JOIN R_HEALTH_LATEST h ON h.REG_ID = r.REG_ID;

CREATE OR REPLACE VIEW R_V_REG_VALUE AS
SELECT s.SYSTEM_CODE,
       s.SYSTEM_GROUP,
       p.PROJECT_CODE,
       rv.REVISION_NAME,
       v.VERSION_NO,
       sec.SECTION_KEY,
       NVL(sv.SECTION_NAME,
           (SELECT MAX(xs.SECTION_NAME) KEEP (DENSE_RANK LAST ORDER BY xv.VERSION_NO)
              FROM R_SYS_SECTION_VER xs
              JOIN R_SYS_VERSION xv ON xv.SYS_VERSION_ID = xs.SYS_VERSION_ID
             WHERE xs.SECTION_ID = sec.SECTION_ID AND xv.STATE <> 'DRAFT')) AS SECTION_NAME,
       st.TYPE_CODE AS SUBCAT_TYPE,
       it.ITEM_NAME,
       i.INPUT_KEY,
       NVL(iv.LABEL,
           (SELECT MAX(xi.LABEL) KEEP (DENSE_RANK LAST ORDER BY xv.VERSION_NO)
              FROM R_SYS_INPUT_VER xi
              JOIN R_SYS_VERSION xv ON xv.SYS_VERSION_ID = xi.SYS_VERSION_ID
             WHERE xi.INPUT_ID = i.INPUT_ID AND xv.STATE <> 'DRAFT')) AS LABEL,
       val.VALUE_SEQ,
       val.VALUE_TEXT,
       val.VALUE_SOURCE,
       CASE WHEN iv.INPUT_ID IS NULL THEN 'N' ELSE 'Y' END AS IN_VERSION_YN,
       val.UPDATED_AT,
       r.STATUS,
       r.MISSING_CNT,
       p.PROJECT_ID,
       p.PROJECT_NAME,
       p.PLM_CODE
  FROM R_REG_VALUE val
  JOIN R_REGISTRATION r ON r.REG_ID = val.REG_ID
  JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = r.SYSTEM_ID
  JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = r.SYS_VERSION_ID
  JOIN R_PROJECT p ON p.PROJECT_ID = r.PROJECT_ID
  LEFT JOIN R_PROJECT_REVISION rv ON rv.REVISION_ID = r.REVISION_ID
  JOIN R_SYS_INPUT i ON i.INPUT_ID = val.INPUT_ID
  JOIN R_SYS_SECTION sec ON sec.SECTION_ID = i.SECTION_ID
  LEFT JOIN R_SUBCAT_TYPE st ON st.SUBCAT_TYPE_ID = sec.SUBCAT_TYPE_ID
  LEFT JOIN R_REG_ITEM it ON it.ITEM_ID = val.ITEM_ID
  LEFT JOIN R_SYS_INPUT_VER iv ON iv.SYS_VERSION_ID = r.SYS_VERSION_ID AND iv.INPUT_ID = i.INPUT_ID
  LEFT JOIN R_SYS_SECTION_VER sv
    ON sv.SYS_VERSION_ID = r.SYS_VERSION_ID AND sv.SECTION_ID = sec.SECTION_ID
 WHERE val.ITEM_ID IS NULL OR it.USE_YN = 'Y'
UNION ALL
SELECT s.SYSTEM_CODE,
       s.SYSTEM_GROUP,
       p.PROJECT_CODE,
       rv.REVISION_NAME,
       v.VERSION_NO,
       NULL,
       NULL,
       NULL,
       NULL,
       NULL,
       NULL,
       NULL,
       NULL,
       NULL,
       'Y',
       r.CREATED_AT,
       r.STATUS,
       r.MISSING_CNT,
       p.PROJECT_ID,
       p.PROJECT_NAME,
       p.PLM_CODE
  FROM R_REGISTRATION r
  JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = r.SYSTEM_ID
  JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = r.SYS_VERSION_ID
  JOIN R_PROJECT p ON p.PROJECT_ID = r.PROJECT_ID
  LEFT JOIN R_PROJECT_REVISION rv ON rv.REVISION_ID = r.REVISION_ID
 WHERE NOT EXISTS (
       -- the same rows the first branch shows: values outside removed Items
       SELECT 1
         FROM R_REG_VALUE xval
         LEFT JOIN R_REG_ITEM xit ON xit.ITEM_ID = xval.ITEM_ID
        WHERE xval.REG_ID = r.REG_ID
          AND (xval.ITEM_ID IS NULL OR xit.USE_YN = 'Y'));
