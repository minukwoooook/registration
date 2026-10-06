-- P9: views for System owners (erd.md 8, ADR-0015). Long format: one row per Registration and
-- one row per value. Owners get SELECT through db/grants/owner_views.sql.

-- One row per Registration. SUPPORT_END_EFF: SUPPORT_END, else the MTO of the Revision (PR) or
-- the latest MTO of the Project (P; NULL when it has no Revision or a Revision without MTO).
-- UPDATED_AT: the latest value change or event (create, status, support period, version, Item,
-- deactivation).
CREATE OR REPLACE VIEW R_V_REG_SUMMARY AS
SELECT s.SYSTEM_CODE,
       p.PROJECT_CODE,
       p.PROJECT_NAME,
       p.PRODUCT_TYPE_CODE AS PRODUCT_TYPE,
       rv.REVISION_NAME,
       rv.MTO_DATE,
       r.SUPPORT_START,
       CASE
         WHEN r.SUPPORT_END IS NOT NULL THEN r.SUPPORT_END
         WHEN r.REVISION_ID IS NOT NULL THEN rv.MTO_DATE
         ELSE (SELECT CASE WHEN COUNT(*) > 0 AND COUNT(*) = COUNT(x.MTO_DATE)
                           THEN MAX(x.MTO_DATE) END
                 FROM R_PROJECT_REVISION x
                WHERE x.PROJECT_ID = r.PROJECT_ID)
       END AS SUPPORT_END_EFF,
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
       ) AS UPDATED_AT
  FROM R_REGISTRATION r
  JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = r.SYSTEM_ID
  JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = r.SYS_VERSION_ID
  JOIN R_PROJECT p ON p.PROJECT_ID = r.PROJECT_ID
  LEFT JOIN R_PROJECT_REVISION rv ON rv.REVISION_ID = r.REVISION_ID
  LEFT JOIN R_HEALTH_LATEST h ON h.REG_ID = r.REG_ID;

-- One row per value of an active Item (or of the common Section). IN_VERSION_YN: the Input is in
-- the version the Registration follows. LABEL and SECTION_NAME come from that version, or, for
-- an Input it does not have, from the latest published or retired version that has it.
CREATE OR REPLACE VIEW R_V_REG_VALUE AS
SELECT s.SYSTEM_CODE,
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
       val.UPDATED_AT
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
 WHERE val.ITEM_ID IS NULL OR it.USE_YN = 'Y';
