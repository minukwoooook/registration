-- P9m: an ERP row (PLM_CODE) is registered once; empty PLM codes may repeat (ADR-0027).
-- Company DB: clean up duplicates first (company/003_plm_code_duplicates.sql).
ALTER TABLE R_PROJECT ADD CONSTRAINT R_UK_PROJECT_PLM_CODE UNIQUE (PLM_CODE);
