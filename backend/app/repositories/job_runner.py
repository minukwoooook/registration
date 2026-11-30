"""JOB_RUN: progress of a long job requested from a screen (D6)."""

import oracledb

from app.models.health import JobOut

STALE_MINUTES = 30

_COLS = "JOB_ID, JOB_TYPE, STATUS, TOTAL_CNT, DONE_CNT, STARTED_AT, FINISHED_AT, ERROR_MSG"


def get(conn: oracledb.Connection, job_id: int) -> JobOut | None:
    with conn.cursor() as cur:
        cur.execute(f"SELECT {_COLS} FROM R_JOB_RUN WHERE JOB_ID = :j", j=job_id)
        r = cur.fetchone()
    if r is None:
        return None
    return JobOut(
        job_id=r[0],
        type=r[1],
        status=r[2],
        total=r[3],
        done=r[4],
        started_at=r[5],
        finished_at=r[6],
        error=r[7],
    )


def lock(conn: oracledb.Connection) -> None:
    """Serialize starting jobs until the transaction ends (two clicks, two workers)."""
    with conn.cursor() as cur:
        cur.execute("LOCK TABLE R_JOB_RUN IN EXCLUSIVE MODE")


def fail_stale(conn: oracledb.Connection, job_type: str) -> None:
    """A RUNNING job older than 30 minutes was cut off (e.g. a restart)."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_JOB_RUN SET STATUS = 'FAILED', ERROR_MSG = 'Stopped',"
            " FINISHED_AT = SYSTIMESTAMP, UPDATED_AT = SYSTIMESTAMP"
            " WHERE JOB_TYPE = :t AND STATUS = 'RUNNING'"
            # STARTED_AT holds the server's wall clock (DEFAULT SYSTIMESTAMP); comparing with the
            # TSTZ itself would go through the session time zone.
            " AND STARTED_AT < CAST(SYSTIMESTAMP AS TIMESTAMP) - NUMTODSINTERVAL(:m, 'MINUTE')",
            t=job_type,
            m=STALE_MINUTES,
        )


def running(conn: oracledb.Connection, job_type: str) -> int | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT MAX(JOB_ID) FROM R_JOB_RUN WHERE JOB_TYPE = :t AND STATUS = 'RUNNING'",
            t=job_type,
        )
        return cur.fetchone()[0]


def insert(conn: oracledb.Connection, job_type: str, user_id: str) -> int:
    with conn.cursor() as cur:
        new_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_JOB_RUN (JOB_TYPE, STATUS, CREATED_BY, UPDATED_BY)"
            " VALUES (:t, 'RUNNING', :u, :u) RETURNING JOB_ID INTO :id",
            t=job_type,
            u=user_id,
            id=new_id,
        )
        return new_id.getvalue()[0]


def set_total(conn: oracledb.Connection, job_id: int, total: int) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_JOB_RUN SET TOTAL_CNT = :n, UPDATED_AT = SYSTIMESTAMP WHERE JOB_ID = :j",
            n=total,
            j=job_id,
        )


def step(conn: oracledb.Connection, job_id: int) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_JOB_RUN SET DONE_CNT = DONE_CNT + 1, UPDATED_AT = SYSTIMESTAMP"
            " WHERE JOB_ID = :j",
            j=job_id,
        )


def finish(conn: oracledb.Connection, job_id: int, error: str | None = None) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_JOB_RUN SET STATUS = :s, ERROR_MSG = :e, FINISHED_AT = SYSTIMESTAMP,"
            " UPDATED_AT = SYSTIMESTAMP WHERE JOB_ID = :j",
            s="FAILED" if error else "DONE",
            e=error.encode()[:4000].decode(errors="ignore") if error else None,
            j=job_id,
        )


def purge(conn: oracledb.Connection, before) -> int:
    """Finished jobs started before `before`."""
    with conn.cursor() as cur:
        cur.setinputsizes(b=oracledb.DB_TYPE_TIMESTAMP)
        cur.execute("DELETE FROM R_JOB_RUN WHERE STATUS <> 'RUNNING' AND STARTED_AT < :b", b=before)
        return cur.rowcount
