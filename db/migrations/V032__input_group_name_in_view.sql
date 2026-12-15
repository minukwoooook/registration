-- P9zzs: R_V_REG_VALUE shows the zone each value is drawn in on the input form (S5), as
-- INPUT_GROUP_NAME at the end (ADR-0047): the Input Group of a common Section Input ('Common'
-- when it has none; the common zone is always called Common, spec.md -> Section), the Section
-- name of an Item Section Input (the row's SECTION_NAME, also when IN_VERSION_YN = 'N', so the
-- two never differ), NULL on the blank row. A common Section Input follows the version the
-- Registration follows like LABEL; when it is not in that version (IN_VERSION_YN = 'N'), the
-- latest published version that has it. SECTION_KEY and SECTION_NAME are unchanged.
-- CREATE OR REPLACE keeps grants and the earlier column order.
-- Apply before deploying the backend (the new longSql reads INPUT_GROUP_NAME; the old backend
-- still works with this applied).
-- Rollback: roll the backend back first, re-run V031's CREATE OR REPLACE VIEW R_V_REG_VALUE
-- statement only, and DELETE FROM R_SCHEMA_VERSION WHERE VERSION = 'V032' so the migrator can
-- apply it again.
-- Company DB: apply by hand.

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
       p.PLM_CODE,
       r.REVISION_ID AS PROJECT_REVISION_ID,
       p.STATUS AS PROJECT_STATUS,
       CASE
         WHEN sec.SUBCAT_TYPE_ID IS NOT NULL THEN
           NVL(sv.SECTION_NAME,
               (SELECT MAX(xs.SECTION_NAME) KEEP (DENSE_RANK LAST ORDER BY xv.VERSION_NO)
                  FROM R_SYS_SECTION_VER xs
                  JOIN R_SYS_VERSION xv ON xv.SYS_VERSION_ID = xs.SYS_VERSION_ID
                 WHERE xs.SECTION_ID = sec.SECTION_ID AND xv.STATE <> 'DRAFT'))
         WHEN iv.INPUT_ID IS NOT NULL THEN NVL(iv.INPUT_GROUP, 'Common')
         ELSE NVL((SELECT MAX(xi.INPUT_GROUP) KEEP (DENSE_RANK LAST ORDER BY xv.VERSION_NO)
                     FROM R_SYS_INPUT_VER xi
                     JOIN R_SYS_VERSION xv ON xv.SYS_VERSION_ID = xi.SYS_VERSION_ID
                    WHERE xi.INPUT_ID = i.INPUT_ID AND xv.STATE <> 'DRAFT'), 'Common')
       END AS INPUT_GROUP_NAME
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
       p.PLM_CODE,
       r.REVISION_ID AS PROJECT_REVISION_ID,
       p.STATUS AS PROJECT_STATUS,
       NULL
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
