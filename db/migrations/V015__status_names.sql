-- PM-facing words (CONTEXT.md → Registration Status): IN_PROGRESS shows as 입력 완료 and DONE as
-- 지원 종료, so "완료" is never read as "input finished".
UPDATE R_CODE SET CODE_NAME = '입력 완료', UPDATED_AT = SYSTIMESTAMP
 WHERE CODE_GROUP = 'REG_STATUS' AND CODE = 'IN_PROGRESS';
UPDATE R_CODE SET CODE_NAME = '지원 종료', UPDATED_AT = SYSTIMESTAMP
 WHERE CODE_GROUP = 'REG_STATUS' AND CODE = 'DONE';
