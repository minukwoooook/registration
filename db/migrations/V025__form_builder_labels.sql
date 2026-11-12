-- P9zw: the S8 settings panel shows these reference labels with the form-builder wording
-- (screens.md → S8 → 입력 정의 편집기 → 설정 영역). Company DB: apply by hand.
UPDATE R_INPUT_TYPE_ATTR_DEF
   SET LABEL = '입력 검증 · 정규식', UPDATED_AT = SYSTIMESTAMP
 WHERE ATTR_KEY = 'regex';

UPDATE R_INPUT_TYPE_ATTR_DEF
   SET LABEL = '조회 쿼리', UPDATED_AT = SYSTIMESTAMP
 WHERE ATTR_KEY = 'option_query_id';

UPDATE R_INPUT_TYPE_ATTR_DEF
   SET LABEL = '여러 개 선택 허용', UPDATED_AT = SYSTIMESTAMP
 WHERE ATTR_KEY = 'multi_yn';

UPDATE R_CODE
   SET CODE_NAME = '직접 목록 작성', UPDATED_AT = SYSTIMESTAMP
 WHERE CODE_GROUP = 'OPTION_SOURCE' AND CODE = 'STATIC';

UPDATE R_CODE
   SET CODE_NAME = '쿼리로 가져오기', UPDATED_AT = SYSTIMESTAMP
 WHERE CODE_GROUP = 'OPTION_SOURCE' AND CODE = 'QUERY';
