"""REGISTRATION, REG_ITEM, REG_VALUE and their history tables."""

from dataclasses import dataclass
from datetime import date, datetime

import oracledb

from app.repositories.rows import is_y, yn


@dataclass
class RegRow:
    id: int
    system_id: int
    version_id: int
    project_id: int
    revision_id: int | None
    origin: str
    support_start: date | None
    support_end: date | None
    status: str
    missing_count: int
    created_by: str | None


@dataclass
class ItemRow:
    id: int
    section_id: int
    name: str
    use: bool


@dataclass
class ValueRow:
    input_id: int
    item_id: int | None
    seq: int
    text: str
    source: str


def _d(v) -> date | None:
    return v.date() if v else None


_COLS = (
    "REG_ID, SYSTEM_ID, SYS_VERSION_ID, PROJECT_ID, REVISION_ID, ORIGIN, SUPPORT_START,"
    " SUPPORT_END, STATUS, MISSING_CNT, CREATED_BY"
)


def _reg(r) -> RegRow:
    return RegRow(r[0], r[1], r[2], r[3], r[4], r[5], _d(r[6]), _d(r[7]), r[8], r[9], r[10])


def get(conn: oracledb.Connection, reg_id: int) -> RegRow | None:
    with conn.cursor() as cur:
        cur.execute(f"SELECT {_COLS} FROM R_REGISTRATION WHERE REG_ID = :r", r=reg_id)
        row = cur.fetchone()
    return _reg(row) if row else None


def lock(conn: oracledb.Connection, reg_id: int) -> RegRow:
    """The row, locked until the transaction ends (FOR UPDATE); a recompute reads after this."""
    with conn.cursor() as cur:
        cur.execute(f"SELECT {_COLS} FROM R_REGISTRATION WHERE REG_ID = :r FOR UPDATE", r=reg_id)
        return _reg(cur.fetchone())


def ids_where(conn: oracledb.Connection, where: str, **binds) -> list[int]:
    with conn.cursor() as cur:
        cur.execute(f"SELECT REG_ID FROM R_REGISTRATION WHERE {where} ORDER BY REG_ID", binds)
        return [r[0] for r in cur.fetchall()]


def find(conn: oracledb.Connection, system_id: int, project_id: int, revision_id: int | None):
    found = ids_where(
        conn,
        "SYSTEM_ID = :s AND PROJECT_ID = :p AND DECODE(REVISION_ID, :r, 1, 0) = 1",
        s=system_id,
        p=project_id,
        r=revision_id,
    )
    return found[0] if found else None


def insert(
    conn: oracledb.Connection,
    *,
    system_id: int,
    version_id: int,
    project_id: int,
    revision_id: int | None,
    origin: str,
    user_id: str,
) -> int:
    with conn.cursor() as cur:
        new_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_REGISTRATION (SYSTEM_ID, SYS_VERSION_ID, PROJECT_ID, REVISION_ID,"
            " ORIGIN, STATUS, CREATED_BY, UPDATED_BY)"
            " VALUES (:s, :v, :p, :r, :o, 'INCOMPLETE', :u, :u)"
            " RETURNING REG_ID INTO :new_id",
            s=system_id,
            v=version_id,
            p=project_id,
            r=revision_id,
            o=origin,
            u=user_id,
            new_id=new_id,
        )
        return new_id.getvalue()[0]


def update_status(
    conn: oracledb.Connection, reg_id: int, status: str, missing: int, changed: bool, user_id: str
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REGISTRATION SET STATUS = :st, MISSING_CNT = :m,"
            " STATUS_AT = CASE WHEN :c = 1 THEN SYSTIMESTAMP ELSE STATUS_AT END,"
            " UPDATED_BY = :u, UPDATED_AT = SYSTIMESTAMP WHERE REG_ID = :r",
            st=status,
            m=missing,
            c=1 if changed else 0,
            u=user_id,
            r=reg_id,
        )


def update_support(
    conn: oracledb.Connection, reg_id: int, start: date | None, end: date | None, user_id: str
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REGISTRATION SET SUPPORT_START = :s, SUPPORT_END = :e, UPDATED_BY = :u,"
            " UPDATED_AT = SYSTIMESTAMP WHERE REG_ID = :r",
            s=start,
            e=end,
            u=user_id,
            r=reg_id,
        )


def set_version(conn: oracledb.Connection, reg_id: int, version_id: int, user_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REGISTRATION SET SYS_VERSION_ID = :v, UPDATED_BY = :u,"
            " UPDATED_AT = SYSTIMESTAMP WHERE REG_ID = :r",
            v=version_id,
            u=user_id,
            r=reg_id,
        )


# --- Items -----------------------------------------------------------------------------------


def items(conn: oracledb.Connection, reg_id: int) -> list[ItemRow]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT ITEM_ID, SECTION_ID, ITEM_NAME, USE_YN FROM R_REG_ITEM WHERE REG_ID = :r"
            " ORDER BY SORT_ORDER, ITEM_ID",
            r=reg_id,
        )
        return [ItemRow(r[0], r[1], r[2], is_y(r[3])) for r in cur.fetchall()]


def insert_item(
    conn: oracledb.Connection, reg_id: int, section_id: int, name: str, user_id: str
) -> int:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT NVL(MAX(SORT_ORDER), 0) + 1 FROM R_REG_ITEM WHERE REG_ID = :r", r=reg_id
        )
        (order,) = cur.fetchone()
        new_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_REG_ITEM (REG_ID, SECTION_ID, ITEM_NAME, SORT_ORDER, CREATED_BY,"
            " UPDATED_BY) VALUES (:r, :s, :n, :o, :u, :u) RETURNING ITEM_ID INTO :new_id",
            r=reg_id,
            s=section_id,
            n=name,
            o=order,
            u=user_id,
            new_id=new_id,
        )
        return new_id.getvalue()[0]


def set_item_use(conn: oracledb.Connection, item_id: int, use: bool, user_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REG_ITEM SET USE_YN = :y, UPDATED_BY = :u, UPDATED_AT = SYSTIMESTAMP"
            " WHERE ITEM_ID = :i",
            y=yn(use),
            u=user_id,
            i=item_id,
        )


# --- values ----------------------------------------------------------------------------------


def values(conn: oracledb.Connection, reg_id: int) -> list[ValueRow]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT INPUT_ID, ITEM_ID, VALUE_SEQ, VALUE_TEXT, VALUE_SOURCE FROM R_REG_VALUE"
            " WHERE REG_ID = :r ORDER BY INPUT_ID, ITEM_ID NULLS FIRST, VALUE_SEQ",
            r=reg_id,
        )
        return [ValueRow(*r) for r in cur.fetchall()]


def replace_cell(
    conn: oracledb.Connection,
    reg_id: int,
    input_id: int,
    item_id: int | None,
    new: list[str],
    source: str,
    user_id: str,
    *,
    old: list[str],
) -> None:
    """Write one cell (all its VALUE_SEQ rows) and record every changed position."""
    with conn.cursor() as cur:
        cur.execute(
            "DELETE FROM R_REG_VALUE WHERE REG_ID = :r AND INPUT_ID = :i"
            " AND DECODE(ITEM_ID, :it, 1, 0) = 1",
            r=reg_id,
            i=input_id,
            it=item_id,
        )
        cur.executemany(
            "INSERT INTO R_REG_VALUE (REG_ID, INPUT_ID, ITEM_ID, VALUE_SEQ, VALUE_TEXT,"
            " VALUE_SOURCE, CREATED_BY, UPDATED_BY) VALUES (:r, :i, :it, :q, :v, :s, :u, :u)",
            [
                {
                    "r": reg_id,
                    "i": input_id,
                    "it": item_id,
                    "q": n,
                    "v": v,
                    "s": source,
                    "u": user_id,
                }
                for n, v in enumerate(new, start=1)
            ],
        )
        hist = []
        for n in range(1, max(len(old), len(new)) + 1):
            o = old[n - 1] if n <= len(old) else None
            v = new[n - 1] if n <= len(new) else None
            if o != v:
                hist.append(
                    {
                        "r": reg_id,
                        "i": input_id,
                        "it": item_id,
                        "q": n,
                        "o": o,
                        "v": v,
                        "s": source,
                        "u": user_id,
                    }
                )
        cur.executemany(
            "INSERT INTO R_REG_VALUE_HIST (REG_ID, INPUT_ID, ITEM_ID, VALUE_SEQ, OLD_VALUE,"
            " NEW_VALUE, VALUE_SOURCE, CHANGED_BY, CREATED_BY, UPDATED_BY)"
            " VALUES (:r, :i, :it, :q, :o, :v, :s, :u, :u, :u)",
            hist,
        )


def set_verified(conn: oracledb.Connection, reg_id: int, input_id: int, item_id: int | None):
    """A Checkbox whose Action passed on save (VERIFIED_AT)."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REG_VALUE SET VERIFIED_AT = SYSTIMESTAMP WHERE REG_ID = :r AND INPUT_ID = :i"
            " AND DECODE(ITEM_ID, :it, 1, 0) = 1",
            r=reg_id,
            i=input_id,
            it=item_id,
        )


def has_user_values(conn: oracledb.Connection, reg_id: int) -> bool:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT COUNT(*) FROM R_REG_VALUE"
            " WHERE REG_ID = :r AND VALUE_SOURCE IN ('USER', 'COPY')",
            r=reg_id,
        )
        return cur.fetchone()[0] > 0


# --- events ----------------------------------------------------------------------------------


def has_status_event(conn: oracledb.Connection, reg_id: int, to_status: str) -> bool:
    """Whether the Registration was ever recorded as changing to `to_status`."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT COUNT(*) FROM R_REG_EVENT_HIST"
            " WHERE REG_ID = :r AND EVENT_TYPE = 'STATUS' AND TO_VALUE = :s",
            r=reg_id,
            s=to_status,
        )
        return cur.fetchone()[0] > 0


def add_event(
    conn: oracledb.Connection,
    reg_id: int,
    event_type: str,
    from_value: str | None,
    to_value: str | None,
    reason: str | None,
    user_id: str,
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_REG_EVENT_HIST (REG_ID, EVENT_TYPE, FROM_VALUE, TO_VALUE, REASON,"
            " CHANGED_BY, CREATED_BY, UPDATED_BY) VALUES (:r, :t, :f, :to_v, :re, :u, :u, :u)",
            r=reg_id,
            t=event_type,
            f=from_value,
            to_v=to_value,
            re=reason,
            u=user_id,
        )


def last_deactivations(
    conn: oracledb.Connection, reg_ids: list[int]
) -> dict[int, tuple[str, datetime]]:
    """Reg ID -> (user ID, time) of the latest manual DEACTIVATE (to 'Y') event."""
    if not reg_ids:
        return {}
    binds = {f"r{i}": r for i, r in enumerate(reg_ids)}
    with conn.cursor() as cur:
        cur.execute(
            "SELECT REG_ID, CHANGED_BY, CHANGED_AT FROM ("
            " SELECT REG_ID, CHANGED_BY, CHANGED_AT,"
            " ROW_NUMBER() OVER (PARTITION BY REG_ID ORDER BY HIST_ID DESC) RN"
            " FROM R_REG_EVENT_HIST WHERE EVENT_TYPE = 'DEACTIVATE' AND TO_VALUE = 'Y'"
            f" AND REG_ID IN ({', '.join(':' + k for k in binds)})) WHERE RN = 1",
            binds,
        )
        return {reg_id: (by, at) for reg_id, by, at in cur.fetchall()}


# --- history ---------------------------------------------------------------------------------


@dataclass
class HistRow:
    kind: str  # VALUE / EVENT
    hist_id: int
    at: datetime
    by: str
    input_id: int | None
    item_id: int | None
    value_seq: int | None
    old_value: str | None
    new_value: str | None
    source: str | None
    event_type: str | None
    from_value: str | None
    to_value: str | None
    reason: str | None


Cursor = tuple[datetime, str, int]  # (at, kind, hist id) of the last row of a page


def history(conn: oracledb.Connection, reg_id: int, after: Cursor | None, n: int) -> list[HistRow]:
    """Value and event history rows, newest first: (time, kind, id) descending."""
    at, kind, hist_id = after or (None, None, None)
    with conn.cursor() as cur:
        cur.setinputsizes(at=oracledb.DB_TYPE_TIMESTAMP)  # a datetime binds as DATE otherwise
        cur.execute(
            "SELECT * FROM ("
            " SELECT 'VALUE' KIND, HIST_ID, CHANGED_AT, CHANGED_BY, INPUT_ID, ITEM_ID, VALUE_SEQ,"
            "  OLD_VALUE, NEW_VALUE, VALUE_SOURCE, CAST(NULL AS VARCHAR2(20)) EVENT_TYPE,"
            "  CAST(NULL AS VARCHAR2(4000)) FROM_VALUE, CAST(NULL AS VARCHAR2(4000)) TO_VALUE,"
            "  CAST(NULL AS VARCHAR2(30)) REASON"
            " FROM R_REG_VALUE_HIST WHERE REG_ID = :r"
            " UNION ALL"
            " SELECT 'EVENT', HIST_ID, CHANGED_AT, CHANGED_BY, NULL, NULL, NULL, NULL, NULL, NULL,"
            "  EVENT_TYPE, FROM_VALUE, TO_VALUE, REASON"
            " FROM R_REG_EVENT_HIST WHERE REG_ID = :r)"
            " WHERE :at IS NULL OR CHANGED_AT < :at OR (CHANGED_AT = :at"
            "  AND (KIND < :kind OR (KIND = :kind AND HIST_ID < :id)))"
            " ORDER BY CHANGED_AT DESC, KIND DESC, HIST_ID DESC FETCH FIRST :n ROWS ONLY",
            r=reg_id,
            at=at,
            kind=kind,
            id=hist_id,
            n=n,
        )
        return [HistRow(*row) for row in cur.fetchall()]


# --- whole Registration ----------------------------------------------------------------------


def delete(conn: oracledb.Connection, reg_id: int) -> None:
    """The Registration with its values, Items, history (ADR-0013) and Health Check results."""
    tables = (
        "R_REG_VALUE_HIST", "R_REG_EVENT_HIST", "R_REG_VALUE", "R_REG_ITEM", "R_HEALTH_HIST",
        "R_HEALTH_LATEST", "R_REGISTRATION",
    )  # fmt: skip
    with conn.cursor() as cur:
        for table in tables:
            cur.execute(f"DELETE FROM {table} WHERE REG_ID = :r", r=reg_id)


def summaries(conn: oracledb.Connection, where: str, **binds) -> list[tuple]:
    """(reg id, system id, system name, scope, revision id, revision name, status, missing)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT g.REG_ID, s.SYSTEM_ID, s.SYSTEM_NAME, s.SCOPE, g.REVISION_ID,"
            " r.REVISION_NAME, g.STATUS, g.MISSING_CNT"
            " FROM R_REGISTRATION g JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = g.SYSTEM_ID"
            " LEFT JOIN R_PROJECT_REVISION r ON r.REVISION_ID = g.REVISION_ID"
            f" WHERE {where} ORDER BY s.SYSTEM_CODE, r.SORT_ORDER NULLS FIRST, g.REG_ID",
            binds,
        )
        return cur.fetchall()


@dataclass
class Brief:
    id: int
    system_id: int
    project_id: int
    revision_id: int | None
    status: str
    missing_count: int
    created_by: str | None


def briefs(conn: oracledb.Connection, project_id: int | None = None) -> list[Brief]:
    """Registrations (of one Project, or all), briefly: recommendations, alarms, overview."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT REG_ID, SYSTEM_ID, PROJECT_ID, REVISION_ID, STATUS, MISSING_CNT, CREATED_BY"
            " FROM R_REGISTRATION WHERE :p IS NULL OR PROJECT_ID = :p ORDER BY REG_ID",
            p=project_id,
        )
        return [Brief(*r) for r in cur.fetchall()]


@dataclass
class SourceRow:
    reg_id: int
    project_id: int
    revision_name: str | None
    status: str
    version_no: int
    updated_at: datetime


def others_of_system(conn: oracledb.Connection, system_id: int, except_id: int) -> list[SourceRow]:
    """The System's other Registrations, most recently updated first (값 불러오기 sources)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT g.REG_ID, g.PROJECT_ID, r.REVISION_NAME, g.STATUS, v.VERSION_NO, g.UPDATED_AT"
            " FROM R_REGISTRATION g JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = g.SYS_VERSION_ID"
            " LEFT JOIN R_PROJECT_REVISION r ON r.REVISION_ID = g.REVISION_ID"
            " WHERE g.SYSTEM_ID = :s AND g.REG_ID <> :r ORDER BY g.UPDATED_AT DESC, g.REG_ID",
            s=system_id,
            r=except_id,
        )
        return [SourceRow(*row) for row in cur.fetchall()]


def logical_ids(conn: oracledb.Connection, system_id: int) -> tuple[dict, dict]:
    """Section key -> SECTION_ID and Input key -> INPUT_ID of a System."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT SECTION_KEY, SECTION_ID FROM R_SYS_SECTION WHERE SYSTEM_ID = :s", s=system_id
        )
        sections = dict(cur.fetchall())
        cur.execute("SELECT INPUT_KEY, INPUT_ID FROM R_SYS_INPUT WHERE SYSTEM_ID = :s", s=system_id)
        inputs = dict(cur.fetchall())
    return sections, inputs


def system_has_registrations(conn: oracledb.Connection, system_id: int) -> bool:
    return bool(ids_where(conn, "SYSTEM_ID = :s", s=system_id))
