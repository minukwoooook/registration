"""Reads of Sync results (api.md → sync-states, sync-runs, sync-query/history,
GET /registrations/{id}/sync)."""

from dataclasses import dataclass
from datetime import datetime

import oracledb

from app.repositories.projects import _ESCAPE
from app.repositories.rows import is_y


@dataclass
class RegSync:
    req_seq: int
    done_seq: int
    failed: bool
    last_status: str | None
    last_error: str | None
    last_applied_at: datetime | None


def reg_sync(conn: oracledb.Connection, reg_id: int) -> RegSync | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT s.REQ_SEQ, s.DONE_SEQ, s.FAILED_YN, r.STATUS, r.ERROR_MSG,"
            " (SELECT MAX(o.FINISHED_AT) FROM R_SYNC_RUN o"
            "   WHERE o.REG_ID = s.REG_ID AND o.STATUS = 'OK')"
            " FROM R_SYNC_STATE s LEFT JOIN R_SYNC_RUN r ON r.RUN_ID = s.LAST_RUN_ID"
            " WHERE s.REG_ID = :r",
            r=reg_id,
        )
        row = cur.fetchone()
    if row is None:
        return None
    return RegSync(row[0], row[1], is_y(row[2]), row[3], row[4], row[5])


# One row per Registration with a request; the last activity is the later of its last request
# and its last attempt. Deleted Registrations stay, without names.
_STATES = """
SELECT * FROM (
  SELECT s.REG_ID, s.REQ_SEQ, s.DONE_SEQ, s.FAILED_YN, s.REQ_EVENT, s.TRY_CNT, s.NEXT_RUN_AT,
         GREATEST(s.REQ_AT, NVL(r.STARTED_AT, s.REQ_AT)) ACT,
         CASE WHEN g.REG_ID IS NULL THEN 'Y' ELSE 'N' END DELETED,
         NVL((SELECT a.ALIAS_NAME FROM R_PROJECT_ALIAS a
               WHERE a.PROJECT_ID = p.PROJECT_ID AND a.TEAM_CODE = :team), p.PROJECT_NAME) PNAME,
         v.REVISION_NAME RNAME,
         r.RUN_ID, r.STATUS, r.SKIP_REASON, r.ROW_CNT, r.ERROR_MSG, r.FAIL_SEQ, r.FAIL_ITEM_NAME,
         r.DEF_HIST_ID, r.FINISHED_AT
    FROM R_SYNC_STATE s
    LEFT JOIN R_SYNC_RUN r ON r.RUN_ID = s.LAST_RUN_ID
    LEFT JOIN R_REGISTRATION g ON g.REG_ID = s.REG_ID
    LEFT JOIN R_PROJECT p ON p.PROJECT_ID = g.PROJECT_ID
    LEFT JOIN R_PROJECT_REVISION v ON v.REVISION_ID = g.REVISION_ID
   WHERE s.SYSTEM_ID = :sys AND s.REQ_SEQ > 0)
 WHERE (:pat IS NULL OR UPPER(PNAME) LIKE :pat ESCAPE '\\' OR UPPER(RNAME) LIKE :pat ESCAPE '\\')
"""
_FAILED = "FAILED_YN = 'Y' AND DELETED = 'N'"  # unresolved


@dataclass
class StateRow:
    reg_id: int
    req_seq: int
    done_seq: int
    failed: bool
    event: str | None
    tries: int
    next_run_at: datetime | None
    activity: datetime
    deleted: bool
    project_name: str | None
    revision_name: str | None
    run_id: int | None
    status: str | None
    skip_reason: str | None
    row_cnt: int | None
    error: str | None
    fail_seq: int | None
    fail_item_name: str | None
    def_hist_id: int | None
    finished_at: datetime | None


def _pattern(q: str | None) -> str | None:
    return "%" + q.upper().translate(_ESCAPE) + "%" if q else None


def states(
    conn: oracledb.Connection,
    system_id: int,
    team: str | None,
    q: str | None,
    fail_only: bool,
    after: tuple[datetime, int] | None,
    n: int,
) -> list[StateRow]:
    """Latest activity first, below `after` (activity, Registration ID)."""
    at, reg = after if after else (None, None)
    where = f" AND {_FAILED}" if fail_only else ""
    with conn.cursor() as cur:
        cur.setinputsizes(at=oracledb.DB_TYPE_TIMESTAMP)
        cur.execute(
            _STATES + where + " AND (:at IS NULL OR ACT < :at OR (ACT = :at AND REG_ID < :reg))"
            " ORDER BY ACT DESC, REG_ID DESC FETCH FIRST :n ROWS ONLY",
            team=team,
            sys=system_id,
            pat=_pattern(q),
            at=at,
            reg=reg,
            n=n,
        )
        rows = cur.fetchall()
    return [StateRow(*r[:3], is_y(r[3]), *r[4:8], is_y(r[8]), *r[9:]) for r in rows]


def counts(
    conn: oracledb.Connection, system_id: int, team: str | None, q: str | None
) -> tuple[int, int]:
    """(all, unresolved failures) with `q` applied."""
    with conn.cursor() as cur:
        cur.execute(
            f"SELECT COUNT(*), NVL(SUM(CASE WHEN {_FAILED} THEN 1 END), 0) FROM ({_STATES})",
            team=team,
            sys=system_id,
            pat=_pattern(q),
        )
        return cur.fetchone()


_RUN_COLS = (
    "RUN_ID, REQ_SEQ, EVENT, TRY_NO, STATUS, SKIP_REASON, ROW_CNT, ERROR_MSG, FAIL_SEQ,"
    " FAIL_ITEM_NAME, DEF_HIST_ID, STARTED_AT, FINISHED_AT"
)


def runs(conn: oracledb.Connection, reg_id: int, before: int | None, n: int) -> list[tuple]:
    """The attempts of a Registration, newest first, below run `before`."""
    with conn.cursor() as cur:
        cur.execute(
            f"SELECT {_RUN_COLS} FROM R_SYNC_RUN WHERE REG_ID = :r"
            " AND (:b IS NULL OR RUN_ID < :b) ORDER BY RUN_ID DESC FETCH FIRST :n ROWS ONLY",
            r=reg_id,
            b=before,
            n=n,
        )
        return cur.fetchall()


@dataclass
class HistEntry:
    hist_id: int
    use: bool
    statements: list[tuple[int, str, str | None]]  # (seq, SQL, section key)
    changed_by: str
    changed_at: datetime


def _hist(conn, where: str, n: int, **binds) -> list[HistEntry]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT HIST_ID, USE_YN, CHANGED_BY, CHANGED_AT FROM R_SYNC_DEF_HIST"
            f" WHERE {where} ORDER BY HIST_ID DESC FETCH FIRST :n ROWS ONLY",
            n=n,
            **binds,
        )
        heads = cur.fetchall()
        out = []
        for hist_id, use, by, at in heads:
            cur.execute(
                "SELECT h.SEQ, h.SQL_TEXT, c.SECTION_KEY FROM R_SYNC_DEF_HIST_STMT h"
                " LEFT JOIN R_SYS_SECTION c ON c.SECTION_ID = h.SECTION_ID"
                " WHERE h.HIST_ID = :h ORDER BY h.SEQ",
                h=hist_id,
            )
            out.append(HistEntry(hist_id, is_y(use), cur.fetchall(), by, at))
    return out


def history(
    conn: oracledb.Connection, system_id: int, before: int | None, n: int
) -> list[HistEntry]:
    return _hist(conn, "SYSTEM_ID = :s AND (:b IS NULL OR HIST_ID < :b)", n, s=system_id, b=before)


def hist_one(conn: oracledb.Connection, hist_id: int) -> HistEntry | None:
    found = _hist(conn, "HIST_ID = :h", 1, h=hist_id)
    return found[0] if found else None
