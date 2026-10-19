-- Company DB only, after 001_assumed_external.sql (P9l, ADR-0026): the ERP view has
-- PLM_PROJECT_CODE instead of BOI_CODE. Apply by hand together with migrations/V016.
-- If R_V_ERP_PROJECT already sits on the real table, redefine it there instead
-- (alias the real column AS PLM_PROJECT_CODE) and skip the R_EXT_ERP_PROJECT changes.

ALTER TABLE R_EXT_ERP_PROJECT ADD (PLM_PROJECT_CODE VARCHAR2(50));
ALTER TABLE R_EXT_ERP_PROJECT DROP COLUMN BOI_CODE;

CREATE OR REPLACE VIEW R_V_ERP_PROJECT AS
  SELECT PROJECT_CODE, PROJECT_NAME, PLM_CODE, PLM_NAME, PRODUCT_TYPE, PLM_PROJECT_CODE
    FROM R_EXT_ERP_PROJECT;
