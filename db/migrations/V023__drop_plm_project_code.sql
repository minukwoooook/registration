-- P9zr: the ERP view dropped PLM_PROJECT_CODE; R_PROJECT follows (ADR-0035). The values are gone
-- for good: nothing uses them and the company view no longer has them.
-- Company DB: apply AFTER the new backend is deployed; the old backend reads this column.
ALTER TABLE R_PROJECT DROP COLUMN PLM_PROJECT_CODE;
