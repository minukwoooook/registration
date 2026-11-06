-- P9zs: Sync statements may now write to any table, so the record of who saved which statements is
-- guarded here instead of by the target check (ADR-0036). Rows are only ever inserted.
-- Row triggers: a DELETE that touches no rows (loading a snapshot into a reset schema) passes.
-- Company DB: the service account needs CREATE TRIGGER.
CREATE OR REPLACE TRIGGER R_TRG_SYNC_DEF_HIST_RO
BEFORE UPDATE OR DELETE ON R_SYNC_DEF_HIST
FOR EACH ROW
BEGIN
    RAISE_APPLICATION_ERROR(-20901, 'Sync Query 변경 이력은 고치거나 지울 수 없습니다');
END;
/

CREATE OR REPLACE TRIGGER R_TRG_SYNC_DEF_STMT_RO
BEFORE UPDATE OR DELETE ON R_SYNC_DEF_HIST_STMT
FOR EACH ROW
BEGIN
    RAISE_APPLICATION_ERROR(-20901, 'Sync Query 변경 이력은 고치거나 지울 수 없습니다');
END;
/
