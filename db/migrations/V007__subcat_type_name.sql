-- P4b follow-up: Sub Category type names are unique ignoring case, like their codes
-- (spec.md → 기준 정보). The API checks first; this index is the backstop.
CREATE UNIQUE INDEX R_UK_SUBCAT_TYPE_NAME ON R_SUBCAT_TYPE (UPPER(TYPE_NAME));
