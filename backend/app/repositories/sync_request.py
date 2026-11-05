"""SYNC_STATE writes of a save's transaction (spec.md → Sync Query → 변경 번호, 트리거)."""

from dataclasses import dataclass

import oracledb


@dataclass
class SyncFlags:
    use: bool
    stopped: bool


def flags(conn: oracledb.Connection, system_id: int) -> SyncFlags:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT SYNC_USE_YN, SYNC_STOP_AT FROM R_SYS_SYSTEM WHERE SYSTEM_ID = :s", s=system_id
        )
        use, stop_at = cur.fetchone()
    return SyncFlags(use == "Y", stop_at is not None)


def request_fp(conn: oracledb.Connection, reg_id: int) -> str | None:
    with conn.cursor() as cur:
        cur.execute("SELECT REQ_FP FROM R_SYNC_STATE WHERE REG_ID = :r", r=reg_id)
        row = cur.fetchone()
    return row[0] if row else None


def raise_request(
    conn: oracledb.Connection, reg_id: int, system_id: int, fp: str, event: str, user_id: str
) -> None:
    """Request number +1 with the fingerprint, run now, tries back to 0. The event stays
    REGISTERED while an unapplied registration is pending."""
    with conn.cursor() as cur:
        cur.execute(
            "MERGE INTO R_SYNC_STATE t USING (SELECT :r REG_ID FROM DUAL) s"
            " ON (t.REG_ID = s.REG_ID)"
            " WHEN MATCHED THEN UPDATE SET t.REQ_SEQ = t.REQ_SEQ + 1, t.REQ_FP = :fp,"
            " t.REQ_EVENT = CASE WHEN t.REQ_SEQ > t.DONE_SEQ AND t.REQ_EVENT = 'REGISTERED'"
            " THEN 'REGISTERED' ELSE :ev END,"
            " t.REQ_AT = SYSTIMESTAMP, t.TRY_CNT = 0, t.NEXT_RUN_AT = SYSTIMESTAMP,"
            " t.FAILED_YN = 'N', t.FAIL_MAIL_YN = 'Y', t.UPDATED_BY = :u,"
            " t.UPDATED_AT = SYSTIMESTAMP"
            " WHEN NOT MATCHED THEN INSERT (REG_ID, SYSTEM_ID, REQ_SEQ, REQ_FP, REQ_EVENT, REQ_AT,"
            " NEXT_RUN_AT, CREATED_BY, UPDATED_BY)"
            " VALUES (:r, :s, 1, :fp, :ev, SYSTIMESTAMP, SYSTIMESTAMP, :u, :u)",
            r=reg_id,
            s=system_id,
            fp=fp,
            ev=event,
            u=user_id,
        )


def set_baseline(
    conn: oracledb.Connection, reg_id: int, system_id: int, fp: str, user_id: str
) -> None:
    """Turning Sync on: the current fingerprint only, the request number stays."""
    with conn.cursor() as cur:
        cur.execute(
            "MERGE INTO R_SYNC_STATE t USING (SELECT :r REG_ID FROM DUAL) s"
            " ON (t.REG_ID = s.REG_ID)"
            " WHEN MATCHED THEN UPDATE SET t.REQ_FP = :fp, t.UPDATED_BY = :u,"
            " t.UPDATED_AT = SYSTIMESTAMP"
            " WHEN NOT MATCHED THEN INSERT (REG_ID, SYSTEM_ID, REQ_FP, CREATED_BY, UPDATED_BY)"
            " VALUES (:r, :s, :fp, :u, :u)",
            r=reg_id,
            s=system_id,
            fp=fp,
            u=user_id,
        )
