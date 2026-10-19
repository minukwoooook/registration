-- P9n: the support period's default end is the Project PRA Date, not the Revision MTO (ADR-0028).
-- R_PROJECT_REVISION.MTO_DATE stays (old values kept) but is no longer read or written.
-- Existing Projects start with PRA_DATE NULL (no default end until it is filled in).
ALTER TABLE R_PROJECT ADD (PRA_DATE DATE);

-- The owner view: PRA_DATE replaces MTO_DATE; SUPPORT_END_EFF = SUPPORT_END, else the PRA Date.
-- CREATE OR REPLACE keeps grants.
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
       ) AS UPDATED_AT
  FROM R_REGISTRATION r
  JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = r.SYSTEM_ID
  JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = r.SYS_VERSION_ID
  JOIN R_PROJECT p ON p.PROJECT_ID = r.PROJECT_ID
  LEFT JOIN R_PROJECT_REVISION rv ON rv.REVISION_ID = r.REVISION_ID
  LEFT JOIN R_HEALTH_LATEST h ON h.REG_ID = r.REG_ID;

-- History reason for a PRA Date change (edit or resync). MTO_CHANGE, REVISION_ADD and
-- REVISION_DELETE stay for older history rows.
INSERT INTO R_CODE (CODE_GROUP, CODE, CODE_NAME, SORT_ORDER, SYSTEM_YN)
  VALUES ('EVENT_REASON', 'PRA_CHANGE', 'PRA Date 변경', 15, 'Y');
