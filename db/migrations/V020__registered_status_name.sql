-- P9zn: PM-facing word for IN_PROGRESS is 등록 완료 (CONTEXT.md → Registration Status, ADR-0032).
-- Registration creation is called "추가" on screen, so "등록" now only means "all required Inputs filled".
UPDATE R_CODE SET CODE_NAME = '등록 완료', UPDATED_AT = SYSTIMESTAMP
 WHERE CODE_GROUP = 'REG_STATUS' AND CODE = 'IN_PROGRESS';
