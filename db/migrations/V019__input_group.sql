-- P9zg: Input Group (erd.md 5, spec.md 1, ADR-0031). A display-only name that groups the common
-- Section's Inputs into zones; NULL = no Input Group (the Common zone). An Input Group exists only
-- as this column's value. Common-Section-only, name clashes and the contiguous SORT_ORDER rule are
-- checked by the app. TRIM(' ') is NULL in Oracle, so blank names need their own test.
-- No owner view reads it, so V_REG_* stay as they are.
ALTER TABLE R_SYS_INPUT_VER ADD (
  INPUT_GROUP VARCHAR2(100 BYTE),
  CONSTRAINT R_CK_SYS_INPUT_VER_GROUP CHECK (
    INPUT_GROUP IS NULL
    OR (TRIM(INPUT_GROUP) IS NOT NULL AND INPUT_GROUP = TRIM(INPUT_GROUP)))
);
