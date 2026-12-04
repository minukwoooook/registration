-- P9zzi: a Dropdown may take several values, like a multi-select Button (spec.md → Input 타입).
-- Adds the multi_yn attribute to Dropdown and lets its default_value hold several values; a
-- single-select Dropdown or Button with several fixed defaults is refused by the Draft check.
-- Deploy the backend and frontend first, then this file: attribute specs are read from the DB,
-- and an older backend would accept a multi-select Dropdown without the bind and link checks.
-- Rollback (only before any multi-select Dropdown is published): delete the row and set the
-- DROPDOWN default_value MULTI_YN back to 'N'.
-- Company DB: apply by hand.
INSERT INTO R_INPUT_TYPE_ATTR_DEF (INPUT_TYPE, ATTR_KEY, LABEL, VALUE_KIND, REQUIRED_YN, MULTI_YN, SORT_ORDER)
VALUES ('DROPDOWN', 'multi_yn', '여러 개 선택 허용', 'YN', 'N', 'N', 3);

UPDATE R_INPUT_TYPE_ATTR_DEF SET MULTI_YN = 'Y'
 WHERE INPUT_TYPE = 'DROPDOWN' AND ATTR_KEY = 'default_value';
