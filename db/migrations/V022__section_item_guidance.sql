-- P9zq: Item guidance of a User Defined Section (erd.md, spec.md → Section 정의). Display-only text
-- for the PM's Item add area; NULL = not set. Values are stored trimmed; User-Defined-only and the
-- byte limits are checked by the app. No owner view reads them, so V_REG_* stay as they are.
ALTER TABLE R_SYS_SECTION_VER ADD (
  ITEM_LABEL       VARCHAR2(100 BYTE),
  ITEM_DESC        VARCHAR2(1000 BYTE),
  ITEM_PLACEHOLDER VARCHAR2(200 BYTE)
);
