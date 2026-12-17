-- P9zzt: several Projects may share a PLM code (one ERP row registered as Projects with other
-- Project Codes or NickNames). The Project Code + NickName pair stays unique (ADR-0048).
-- Undo only while no PLM code repeats (company/003_plm_code_duplicates.sql returns no rows).
ALTER TABLE R_PROJECT DROP CONSTRAINT R_UK_PROJECT_PLM_CODE;
