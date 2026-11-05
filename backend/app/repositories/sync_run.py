"""SQL of a Sync run (architecture.md → sync runner ③–⑦): the per-Registration lock, SYNC_STATE
updates written as single conditional UPDATEs, SYNC_RUN rows and the System's Sync stop."""

from dataclasses import dataclass

import oracledb

from app.repositories.rows import is_y


@dataclass
class Due:
    system_id: int
    req_seq: int  # the request this attempt applies (r)
    try_cnt: int
    event: str | None


@dataclass
class DefStmt:
    seq: int
    section_id: int | None
    sql_text: str


@dataclass
class Definition:
    hist_id: int
    use: bool
    statements: list[DefStmt]


def take_lock(conn: oracledb.Connection, reg_id: int) -> bool:
    """Lock the Registration's SYNC_REG_LOCK row without waiting (made first if missing).
    False: another attempt holds it."""
    sql = "SELECT REG_ID FROM R_SYNC_REG_LOCK WHERE REG_ID = :r FOR UPDATE SKIP LOCKED"
    with conn.cursor() as cur:
        cur.execute(sql, r=reg_id)
        if cur.fetchone():
            return True
        try:
            cur.execute(
                "INSERT INTO R_SYNC_REG_LOCK (REG_ID, CREATED_BY, UPDATED_BY)"
                " VALUES (:r, 'SYSTEM', 'SYSTEM')",
                r=reg_id,
            )
            conn.commit()
        except oracledb.IntegrityError:
            conn.rollback()  # it exists (another worker made it at the same time)
        cur.execute(sql, r=reg_id)
        return cur.fetchone() is not None


def lock_free(conn: oracledb.Connection, reg_id: int) -> bool:
    """No attempt holds the lock; if the row exists it stays locked by this transaction."""
    with conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_SYNC_REG_LOCK WHERE REG_ID = :r", r=reg_id)
        if cur.fetchone()[0] == 0:
            return True
        cur.execute(
            "SELECT REG_ID FROM R_SYNC_REG_LOCK WHERE REG_ID = :r FOR UPDATE SKIP LOCKED",
            r=reg_id,
        )
        return cur.fetchone() is not None


def due(conn: oracledb.Connection, reg_id: int) -> Due | None:
    """Something left to apply, not failed, its time has come and the System is not stopped."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT s.SYSTEM_ID, s.REQ_SEQ, s.TRY_CNT, s.REQ_EVENT FROM R_SYNC_STATE s"
            " JOIN R_SYS_SYSTEM y ON y.SYSTEM_ID = s.SYSTEM_ID"
            " WHERE s.REG_ID = :r AND s.REQ_SEQ > s.DONE_SEQ AND s.FAILED_YN = 'N'"
            # TIMESTAMP columns hold DB time; compared as is, not in the session's time zone
            " AND s.NEXT_RUN_AT <= CAST(SYSTIMESTAMP AS TIMESTAMP) AND y.SYNC_STOP_AT IS NULL",
            r=reg_id,
        )
        row = cur.fetchone()
    return Due(*row) if row else None


def start(conn: oracledb.Connection, reg_id: int, d: Due) -> int:
    """A RUNNING attempt for request d.req_seq, now the last attempt of the Registration."""
    with conn.cursor() as cur:
        run_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_SYNC_RUN (REG_ID, SYSTEM_ID, REQ_SEQ, EVENT, TRY_NO, STATUS, STARTED_AT,"
            " CREATED_BY, UPDATED_BY) VALUES (:r, :s, :q, :ev, :t, 'RUNNING', SYSTIMESTAMP,"
            " 'SYSTEM', 'SYSTEM') RETURNING RUN_ID INTO :id",
            r=reg_id,
            s=d.system_id,
            q=d.req_seq,
            ev=d.event,
            t=d.try_cnt + 1,
            id=run_id,
        )
        rid = run_id.getvalue()[0]
        cur.execute(
            "UPDATE R_SYNC_STATE SET LAST_RUN_ID = :id, UPDATED_AT = SYSTIMESTAMP"
            " WHERE REG_ID = :r",
            id=rid,
            r=reg_id,
        )
    return rid


def definition(conn: oracledb.Connection, system_id: int) -> Definition | None:
    """The latest history entry: what a run uses and records."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT HIST_ID, USE_YN FROM R_SYNC_DEF_HIST WHERE SYSTEM_ID = :s"
            " ORDER BY HIST_ID DESC FETCH FIRST 1 ROW ONLY",
            s=system_id,
        )
        row = cur.fetchone()
        if row is None:
            return None
        cur.execute(
            "SELECT SEQ, SECTION_ID, SQL_TEXT FROM R_SYNC_DEF_HIST_STMT WHERE HIST_ID = :h"
            " ORDER BY SEQ",
            h=row[0],
        )
        return Definition(row[0], is_y(row[1]), [DefStmt(*r) for r in cur.fetchall()])


def _applied(cur, reg_id: int, req_seq: int) -> None:
    cur.execute(
        "UPDATE R_SYNC_STATE SET DONE_SEQ = GREATEST(DONE_SEQ, :q), TRY_CNT = 0,"
        " UPDATED_AT = SYSTIMESTAMP WHERE REG_ID = :r",
        q=req_seq,
        r=reg_id,
    )


def succeed(
    conn: oracledb.Connection, reg_id: int, run_id: int, req_seq: int, hist_id: int, rows: int
) -> None:
    with conn.cursor() as cur:
        _applied(cur, reg_id, req_seq)
        cur.execute(
            "UPDATE R_SYNC_RUN SET STATUS = 'OK', DEF_HIST_ID = :h, ROW_CNT = :n,"
            " FINISHED_AT = SYSTIMESTAMP, UPDATED_AT = SYSTIMESTAMP WHERE RUN_ID = :id",
            h=hist_id,
            n=rows,
            id=run_id,
        )


def skip(
    conn: oracledb.Connection,
    reg_id: int,
    run_id: int,
    req_seq: int,
    reason: str,
    hist_id: int | None,
) -> None:
    with conn.cursor() as cur:
        _applied(cur, reg_id, req_seq)
        cur.execute(
            "UPDATE R_SYNC_RUN SET STATUS = 'SKIPPED', SKIP_REASON = :why, DEF_HIST_ID = :h,"
            " FINISHED_AT = SYSTIMESTAMP, UPDATED_AT = SYSTIMESTAMP WHERE RUN_ID = :id",
            why=reason,
            h=hist_id,
            id=run_id,
        )


def count_failure(
    conn: oracledb.Connection,
    reg_id: int,
    run_id: int,
    req_seq: int,
    *,
    max_tries: int,
    retry_minutes: int,
) -> int:
    """One failed try, only while `run_id` is still the last attempt and its request is not
    applied. A newer request starts over (tries 0, now); the last try fails it. Returns rows."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYNC_STATE SET"
            " TRY_CNT = CASE WHEN REQ_SEQ > :q THEN 0 ELSE TRY_CNT + 1 END,"
            " FAILED_YN = CASE WHEN REQ_SEQ <= :q AND TRY_CNT + 1 >= :mx THEN 'Y' ELSE 'N' END,"
            " FAIL_MAIL_YN = CASE WHEN REQ_SEQ <= :q AND TRY_CNT + 1 >= :mx THEN 'N'"
            " ELSE FAIL_MAIL_YN END,"
            " NEXT_RUN_AT = CASE WHEN REQ_SEQ > :q THEN SYSTIMESTAMP"
            " WHEN TRY_CNT + 1 >= :mx THEN NULL"
            " ELSE SYSTIMESTAMP + NUMTODSINTERVAL(:mins, 'MINUTE') END,"
            " UPDATED_AT = SYSTIMESTAMP"
            " WHERE REG_ID = :r AND LAST_RUN_ID = :id AND DONE_SEQ < :q",
            q=req_seq,
            mx=max_tries,
            mins=retry_minutes,
            r=reg_id,
            id=run_id,
        )
        return cur.rowcount


def close_failed(
    conn: oracledb.Connection,
    run_id: int,
    error: str,
    fail_seq: int | None,
    item: str | None,
    hist_id: int | None,
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYNC_RUN SET STATUS = 'FAIL', ERROR_MSG = SUBSTRB(:e, 1, 4000),"
            " FAIL_SEQ = :seq, FAIL_ITEM_NAME = :it, DEF_HIST_ID = NVL(:h, DEF_HIST_ID),"
            " FINISHED_AT = SYSTIMESTAMP, UPDATED_AT = SYSTIMESTAMP"
            " WHERE RUN_ID = :id AND STATUS = 'RUNNING'",
            e=error,
            seq=fail_seq,
            it=item,
            h=hist_id,
            id=run_id,
        )


def stop_system(conn: oracledb.Connection, system_id: int, run_id: int) -> bool:
    """Stop the System's Sync unless it is already stopped; True for the attempt that did."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYNC_STOP_AT = SYSTIMESTAMP, SYNC_STOP_RUN_ID = :id"
            " WHERE SYSTEM_ID = :s AND SYNC_STOP_AT IS NULL",
            id=run_id,
            s=system_id,
        )
        return cur.rowcount == 1


def resume_system(conn: oracledb.Connection, system_id: int, user_id: str) -> bool:
    """Clear the Sync stop; False when it was not stopped."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYNC_STOP_AT = NULL, SYNC_STOP_RUN_ID = NULL,"
            " UPDATED_BY = :u, UPDATED_AT = SYSTIMESTAMP"
            " WHERE SYSTEM_ID = :s AND SYNC_STOP_AT IS NOT NULL",
            u=user_id,
            s=system_id,
        )
        return cur.rowcount == 1


def retry_failed(conn: oracledb.Connection, reg_id: int, user_id: str) -> bool:
    """Rerun a failed Registration: request number +1, tries 0, run now. False when it is not
    failed."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYNC_STATE SET REQ_SEQ = REQ_SEQ + 1, REQ_AT = SYSTIMESTAMP, TRY_CNT = 0,"
            " NEXT_RUN_AT = SYSTIMESTAMP, FAILED_YN = 'N', FAIL_MAIL_YN = 'Y', UPDATED_BY = :u,"
            " UPDATED_AT = SYSTIMESTAMP WHERE REG_ID = :r AND FAILED_YN = 'Y'",
            u=user_id,
            r=reg_id,
        )
        return cur.rowcount == 1


@dataclass
class FailedRun:
    reg_id: int
    fail_seq: int | None
    fail_item_name: str | None
    error: str | None


def failed_run(conn: oracledb.Connection, run_id: int) -> FailedRun | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT REG_ID, FAIL_SEQ, FAIL_ITEM_NAME, ERROR_MSG FROM R_SYNC_RUN WHERE RUN_ID = :id",
            id=run_id,
        )
        row = cur.fetchone()
    return FailedRun(*row) if row else None


def due_ids(conn: oracledb.Connection) -> list[int]:
    """Registrations whose turn has come (as in `due`), the longest waiting first."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT s.REG_ID FROM R_SYNC_STATE s JOIN R_SYS_SYSTEM y ON y.SYSTEM_ID = s.SYSTEM_ID"
            " WHERE s.REQ_SEQ > s.DONE_SEQ AND s.FAILED_YN = 'N'"
            " AND s.NEXT_RUN_AT <= CAST(SYSTIMESTAMP AS TIMESTAMP) AND y.SYNC_STOP_AT IS NULL"
            " ORDER BY s.NEXT_RUN_AT, s.REG_ID"
        )
        return [r for (r,) in cur.fetchall()]


@dataclass
class NewFailure:
    system_id: int
    reg_id: int
    tries: int
    error: str | None
    fail_seq: int | None
    fail_item_name: str | None
    last_at: object  # the last attempt's end


def new_failures(conn: oracledb.Connection) -> list[NewFailure]:
    """Failed and not yet in a mail, locked until the mail is in, by System and Registration."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT s.SYSTEM_ID, s.REG_ID, s.TRY_CNT, r.ERROR_MSG, r.FAIL_SEQ, r.FAIL_ITEM_NAME,"
            " NVL(r.FINISHED_AT, r.STARTED_AT) FROM R_SYNC_STATE s"
            " LEFT JOIN R_SYNC_RUN r ON r.RUN_ID = s.LAST_RUN_ID"
            " WHERE s.FAILED_YN = 'Y' AND s.FAIL_MAIL_YN = 'N'"
            " ORDER BY s.SYSTEM_ID, s.REG_ID FOR UPDATE OF s.FAIL_MAIL_YN"
        )
        return [NewFailure(*row) for row in cur.fetchall()]


def mark_mailed(conn: oracledb.Connection, reg_ids: list[int]) -> None:
    with conn.cursor() as cur:
        cur.executemany(
            "UPDATE R_SYNC_STATE SET FAIL_MAIL_YN = 'Y', UPDATED_AT = SYSTIMESTAMP"
            " WHERE REG_ID = :r",
            [{"r": r} for r in reg_ids],
        )


def purge(conn: oracledb.Connection, before) -> tuple[int, int]:
    """(attempts, states) deleted: attempts started before `before`, and the states of deleted
    Registrations last changed before it (spec.md → Sync Query → 보관)."""
    with conn.cursor() as cur:
        cur.setinputsizes(b=oracledb.DB_TYPE_TIMESTAMP)
        cur.execute("DELETE FROM R_SYNC_RUN WHERE STARTED_AT < :b", b=before)
        run_cnt = cur.rowcount
        cur.setinputsizes(b=oracledb.DB_TYPE_TIMESTAMP)
        cur.execute(
            "DELETE FROM R_SYNC_STATE s WHERE s.UPDATED_AT < :b"
            " AND NOT EXISTS (SELECT 1 FROM R_REGISTRATION g WHERE g.REG_ID = s.REG_ID)",
            b=before,
        )
        return run_cnt, cur.rowcount


def cut_off(conn: oracledb.Connection, minutes: int) -> list[tuple[int, int, int]]:
    """(run, Registration, request) of the RUNNING attempts started more than `minutes` ago."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT RUN_ID, REG_ID, REQ_SEQ FROM R_SYNC_RUN WHERE STATUS = 'RUNNING'"
            " AND STARTED_AT < CAST(SYSTIMESTAMP AS TIMESTAMP) - NUMTODSINTERVAL(:m, 'MINUTE')"
            " ORDER BY RUN_ID",
            m=minutes,
        )
        return cur.fetchall()
