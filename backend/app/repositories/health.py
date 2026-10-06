"""SYS_SYSTEM's Health Check query, HEALTH_LATEST and HEALTH_HIST."""

from dataclasses import dataclass
from datetime import datetime

import oracledb

from app.models.health import HealthRecent
from app.repositories.rows import is_y, yn


@dataclass
class CheckQuery:
    query_id: int | None
    sql_text: str | None
    use: bool


def check_query(conn: oracledb.Connection, system_id: int) -> CheckQuery:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT s.HEALTH_QUERY_ID, q.SQL_TEXT, s.HEALTH_USE_YN FROM R_SYS_SYSTEM s"
            " LEFT JOIN R_ADMIN_QUERY q ON q.QUERY_ID = s.HEALTH_QUERY_ID WHERE s.SYSTEM_ID = :s",
            s=system_id,
        )
        r = cur.fetchone()
    return CheckQuery(r[0], r[1], is_y(r[2]))


def set_check_query(
    conn: oracledb.Connection, system_id: int, query_id: int | None, use: bool, user_id: str
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET HEALTH_QUERY_ID = :q, HEALTH_USE_YN = :u, UPDATED_BY = :who,"
            " UPDATED_AT = SYSTIMESTAMP WHERE SYSTEM_ID = :s",
            q=query_id,
            u=yn(use),
            who=user_id,
            s=system_id,
        )


@dataclass
class Target:
    reg_id: int
    system_id: int
    sql_text: str


def targets(conn: oracledb.Connection, reg_id: int | None = None) -> list[Target]:
    """Registrations to check: IN_PROGRESS, of a System with a query in use."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT g.REG_ID, g.SYSTEM_ID, q.SQL_TEXT FROM R_REGISTRATION g"
            " JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = g.SYSTEM_ID"
            " JOIN R_ADMIN_QUERY q ON q.QUERY_ID = s.HEALTH_QUERY_ID"
            " WHERE g.STATUS = 'IN_PROGRESS' AND s.HEALTH_USE_YN = 'Y'"
            " AND (:r IS NULL OR g.REG_ID = :r) ORDER BY g.REG_ID",
            r=reg_id,
        )
        return [Target(*r) for r in cur.fetchall()]


def streak(conn: oracledb.Connection, reg_id: int) -> int:
    with conn.cursor() as cur:
        cur.execute("SELECT FAIL_COUNT FROM R_HEALTH_LATEST WHERE REG_ID = :r", r=reg_id)
        r = cur.fetchone()
    return r[0] if r else 0


def _fit(message: str) -> str:
    """At most 4000 bytes (VARCHAR2(4000))."""
    return message.encode()[:4000].decode(errors="ignore")


def save(
    conn: oracledb.Connection, reg_id: int, status: str, message: str, fail_count: int, by: str
) -> datetime:
    """Store a result as the latest and in the history; returns its check time."""
    with conn.cursor() as cur:
        cur.execute("SELECT CAST(SYSTIMESTAMP AS TIMESTAMP) FROM DUAL")  # like DEFAULT SYSTIMESTAMP
        (at,) = cur.fetchone()
        cur.setinputsizes(at=oracledb.DB_TYPE_TIMESTAMP)
        binds = {"r": reg_id, "st": status, "m": _fit(message), "at": at, "who": by}
        cur.execute(
            "MERGE INTO R_HEALTH_LATEST h USING (SELECT :r AS REG_ID FROM DUAL) s"
            " ON (h.REG_ID = s.REG_ID)"
            " WHEN MATCHED THEN UPDATE SET STATUS = :st, MESSAGE = :m, CHECKED_AT = :at,"
            " FAIL_COUNT = :n, UPDATED_BY = :who, UPDATED_AT = SYSTIMESTAMP"
            " WHEN NOT MATCHED THEN INSERT (REG_ID, STATUS, MESSAGE, CHECKED_AT, FAIL_COUNT,"
            " CREATED_BY, UPDATED_BY) VALUES (:r, :st, :m, :at, :n, :who, :who)",
            {**binds, "n": fail_count},
        )
        cur.setinputsizes(at=oracledb.DB_TYPE_TIMESTAMP)
        cur.execute(
            "INSERT INTO R_HEALTH_HIST (REG_ID, STATUS, MESSAGE, CHECKED_AT, CREATED_BY,"
            " UPDATED_BY) VALUES (:r, :st, :m, :at, :who, :who)",
            binds,
        )
    return at


@dataclass
class Latest:
    status: str
    message: str | None
    fail_count: int
    checked_at: datetime


def latest_all(conn: oracledb.Connection) -> dict[int, Latest]:
    with conn.cursor() as cur:
        cur.execute("SELECT REG_ID, STATUS, MESSAGE, FAIL_COUNT, CHECKED_AT FROM R_HEALTH_LATEST")
        return {r[0]: Latest(*r[1:]) for r in cur.fetchall()}


def history(
    conn: oracledb.Connection, reg_id: int, before_id: int | None, n: int
) -> list[tuple[int, str, str | None, datetime]]:
    """(hist id, status, message, checked at), newest first, below `before_id`."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT HIST_ID, STATUS, MESSAGE, CHECKED_AT FROM R_HEALTH_HIST"
            " WHERE REG_ID = :r AND (:b IS NULL OR HIST_ID < :b)"
            " ORDER BY HIST_ID DESC FETCH FIRST :n ROWS ONLY",
            r=reg_id,
            b=before_id,
            n=n,
        )
        return cur.fetchall()


def purge(conn: oracledb.Connection, before: datetime) -> int:
    with conn.cursor() as cur:
        cur.setinputsizes(b=oracledb.DB_TYPE_TIMESTAMP)
        cur.execute("DELETE FROM R_HEALTH_HIST WHERE CHECKED_AT < :b", b=before)
        return cur.rowcount


@dataclass
class SystemReg:
    """An IN_PROGRESS Registration of a System, with its latest result if any."""

    reg_id: int
    project_id: int
    project_name: str
    revision_name: str | None
    latest: Latest | None


def in_progress(conn: oracledb.Connection, system_id: int) -> list[SystemReg]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT g.REG_ID, p.PROJECT_ID, p.PROJECT_NAME, r.REVISION_NAME,"
            " h.STATUS, h.MESSAGE, h.FAIL_COUNT, h.CHECKED_AT"
            " FROM R_REGISTRATION g JOIN R_PROJECT p ON p.PROJECT_ID = g.PROJECT_ID"
            " LEFT JOIN R_PROJECT_REVISION r ON r.REVISION_ID = g.REVISION_ID"
            " LEFT JOIN R_HEALTH_LATEST h ON h.REG_ID = g.REG_ID"
            " WHERE g.SYSTEM_ID = :s AND g.STATUS = 'IN_PROGRESS'"
            " ORDER BY p.PROJECT_CODE, r.SORT_ORDER NULLS FIRST, g.REG_ID",
            s=system_id,
        )
        return [
            SystemReg(r[0], r[1], r[2], r[3], Latest(*r[4:]) if r[4] else None)
            for r in cur.fetchall()
        ]


def recent(conn: oracledb.Connection, system_id: int) -> HealthRecent:
    """Latest results of the System's Registrations still IN_PROGRESS."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT NVL(SUM(CASE h.STATUS WHEN 'OK' THEN 1 END), 0),"
            " NVL(SUM(CASE h.STATUS WHEN 'WARN' THEN 1 END), 0),"
            " NVL(SUM(CASE h.STATUS WHEN 'FAIL' THEN 1 END), 0), MAX(h.CHECKED_AT)"
            " FROM R_HEALTH_LATEST h JOIN R_REGISTRATION g ON g.REG_ID = h.REG_ID"
            " WHERE g.SYSTEM_ID = :s AND g.STATUS = 'IN_PROGRESS'",
            s=system_id,
        )
        ok, warn, fail, at = cur.fetchone()
    return HealthRecent(ok=ok, warn=warn, fail=fail, last_checked_at=at)
