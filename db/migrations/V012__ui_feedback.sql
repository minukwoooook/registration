-- UI feedback after P9: the default attribute says where the value comes from, like the
-- option source (screens.md → S8 속성 패널).
UPDATE R_INPUT_TYPE_ATTR_DEF
   SET LABEL = '기본값 출처', UPDATED_AT = SYSTIMESTAMP
 WHERE ATTR_KEY = 'default_source';
