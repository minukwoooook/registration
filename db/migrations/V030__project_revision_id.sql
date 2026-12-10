-- P9zzp: owners keep (Project, Revision) by a key that survives a rename of the Project Code,
-- the NickName or the Revision (ADR-0046). R_PROJECT_REVISION.REVISION_ID goes out as
-- PROJECT_REVISION_ID, so it does not read as "the ID of EVT0" shared by every Project.
-- The two owner views gain it at the end (NULL for a P System); R_V_REG_PROJECT_REVISION gives
-- every Project and Revision by that key: one row per Revision, one row with NULL Revision
-- columns for a Project without any. CREATE OR REPLACE keeps grants; the new view needs
-- db/grants/owner_views.sql for each owner account.
-- Apply this before deploying the backend (the old backend reads the views by column name).
-- Rollback: re-create the two views from V029's CREATE OR REPLACE VIEW statements only (not the
-- whole file: its constraint and index changes would fail), DROP VIEW R_V_REG_PROJECT_REVISION,
-- and DELETE FROM R_SCHEMA_VERSION WHERE VERSION = 'V030' so the migrator can apply it again.
-- Company DB: apply by hand.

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
       p.PLM_CODE,
       r.REVISION_ID AS PROJECT_REVISION_ID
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
       p.PLM_CODE,
       r.REVISION_ID AS PROJECT_REVISION_ID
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
       r.REVISION_ID AS PROJECT_REVISION_ID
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

CREATE OR REPLACE VIEW R_V_REG_PROJECT_REVISION AS
SELECT p.PROJECT_ID,
       p.PROJECT_CODE,
       p.PROJECT_NAME,
       p.PLM_CODE,
       rv.REVISION_ID AS PROJECT_REVISION_ID,
       rv.REVISION_NAME
  FROM R_PROJECT p
  LEFT JOIN R_PROJECT_REVISION rv ON rv.PROJECT_ID = p.PROJECT_ID;
