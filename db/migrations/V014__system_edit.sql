-- P9c: the Text regex attribute is named for what it does, checking the value PM types
-- (screens.md → S8 속성 패널).
UPDATE R_INPUT_TYPE_ATTR_DEF
   SET LABEL = '입력값 형식 검사', UPDATED_AT = SYSTIMESTAMP
 WHERE ATTR_KEY = 'regex';
