-- P9zzu: the close-projects batch closes a Project 30 days after its PRA Date once every
-- Registration has ended (ADR-0049). A person reopening a closed Project sets 'N', and the
-- batch leaves it alone from then on. Existing rows start as 'Y': check the first run's list
-- with company/007_auto_close_preview.sql and set 'N' on any that must stay open.
-- Undo: ALTER TABLE R_PROJECT DROP COLUMN AUTO_CLOSE_YN (the older Backend does not read it).
ALTER TABLE R_PROJECT ADD AUTO_CLOSE_YN CHAR(1) DEFAULT 'Y' NOT NULL;
