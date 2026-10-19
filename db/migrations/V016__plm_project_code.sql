-- P9l: the ERP view dropped BOI_CODE and added PLM_PROJECT_CODE; R_PROJECT follows (ADR-0026).
-- Not renamed: the two values mean different things. Existing Projects are filled in by hand.
ALTER TABLE R_PROJECT ADD (PLM_PROJECT_CODE VARCHAR2(50));
ALTER TABLE R_PROJECT DROP COLUMN BOI_CODE;
