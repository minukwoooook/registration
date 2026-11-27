-- P9zzd: the owner value view (erd.md 8, ADR-0015) gains the Registration's STATUS and
-- MISSING_CNT at the end, so owners can pick 등록 완료 values without joining R_V_REG_SUMMARY.
-- A Registration with no visible value row (a System without Inputs, nothing entered yet, or
-- values only on removed Items) shows as one blank row, so every System is queried the same way:
-- UPDATED_AT = the Registration's CREATED_AT, IN_VERSION_YN = 'Y', Section/Item/Input/value NULL.
-- The existing columns keep their order. CREATE OR REPLACE keeps grants.
-- Rollback: run only V013's CREATE OR REPLACE VIEW R_V_REG_VALUE statement (not the whole file:
-- its R_V_REG_SUMMARY is older than V018). Company DB: apply by hand.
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
       r.MISSING_CNT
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
       r.MISSING_CNT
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
