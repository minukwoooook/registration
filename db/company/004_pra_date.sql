-- Company DB only, after 001_assumed_external.sql and 002 (P9n, ADR-0028): the ERP view gains
-- the Project PRA date. Apply by hand together with migrations/V018.
-- If R_V_ERP_PROJECT already sits on the real table, redefine it there instead
-- (alias the real PRA column AS PRA_DATE, a DATE) and skip the R_EXT_ERP_PROJECT change.

ALTER TABLE R_EXT_ERP_PROJECT ADD (PRA_DATE DATE);

CREATE OR REPLACE VIEW R_V_ERP_PROJECT AS
  SELECT PROJECT_CODE, PROJECT_NAME, PLM_CODE, PLM_NAME, PRODUCT_TYPE, PLM_PROJECT_CODE, PRA_DATE
    FROM R_EXT_ERP_PROJECT;
