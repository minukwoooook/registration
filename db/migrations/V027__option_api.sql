-- P9zzh: Dropdown/Button options from an option API (spec.md → 옵션 API, ADR-0042).
-- Adds the option source code API and the option_api_key attribute; the option_api_param.<name>
-- attributes have no rows (the chosen option API declares them, like action_param.<name>).
-- Deploy the backend and frontend first, then this file: the S8 option source choices come from
-- R_CODE, and an older backend would accept API Inputs without checking them.
-- Rollback (only before any API Input is published): delete these rows.
-- Company DB: apply by hand.
INSERT INTO R_CODE (CODE_GROUP, CODE, CODE_NAME, SORT_ORDER, SYSTEM_YN)
VALUES ('OPTION_SOURCE', 'API', 'API로 가져오기', 3, 'Y');

INSERT INTO R_INPUT_TYPE_ATTR_DEF (INPUT_TYPE, ATTR_KEY, LABEL, VALUE_KIND, REQUIRED_YN, MULTI_YN, SORT_ORDER)
VALUES ('DROPDOWN', 'option_api_key', '옵션 API', 'TEXT', 'N', 'N', 2);
INSERT INTO R_INPUT_TYPE_ATTR_DEF (INPUT_TYPE, ATTR_KEY, LABEL, VALUE_KIND, REQUIRED_YN, MULTI_YN, SORT_ORDER)
VALUES ('BUTTON', 'option_api_key', '옵션 API', 'TEXT', 'N', 'N', 2);
