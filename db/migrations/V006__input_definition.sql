-- P4b: implicit common Section, User Defined as the only type without a list query (ADR-0020).

-- User Defined is the one Sub Category type without a list query; types added later are listed.
INSERT INTO R_SUBCAT_TYPE (TYPE_CODE, TYPE_NAME, LIST_QUERY_ID, NEED_REVISION_YN, USE_YN,
                         CREATED_BY, UPDATED_BY)
SELECT 'USER_DEFINED', 'User Defined', NULL, 'N', 'Y', 'MIGRATION', 'MIGRATION' FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM R_SUBCAT_TYPE WHERE TYPE_CODE = 'USER_DEFINED');

-- Every System has exactly one common Section. Give the ones without it an empty one,
-- in every version (an empty Section is neither shown nor counted).
INSERT INTO R_SYS_SECTION (SYSTEM_ID, SECTION_KEY, SUBCAT_TYPE_ID, CREATED_BY, UPDATED_BY)
SELECT s.SYSTEM_ID, 'common', NULL, 'MIGRATION', 'MIGRATION' FROM R_SYS_SYSTEM s
 WHERE NOT EXISTS (SELECT 1 FROM R_SYS_SECTION x
                    WHERE x.SYSTEM_ID = s.SYSTEM_ID AND x.SUBCAT_TYPE_ID IS NULL);

INSERT INTO R_SYS_SECTION_VER (SYS_VERSION_ID, SECTION_ID, SECTION_NAME, MIN_ITEMS, SORT_ORDER,
                             CREATED_BY, UPDATED_BY)
SELECT v.SYS_VERSION_ID, c.SECTION_ID, 'Common', 0, 0, 'MIGRATION', 'MIGRATION'
  FROM R_SYS_SECTION c JOIN R_SYS_VERSION v ON v.SYSTEM_ID = c.SYSTEM_ID
 WHERE c.SUBCAT_TYPE_ID IS NULL
   AND NOT EXISTS (SELECT 1 FROM R_SYS_SECTION_VER x
                    WHERE x.SYS_VERSION_ID = v.SYS_VERSION_ID AND x.SECTION_ID = c.SECTION_ID);
