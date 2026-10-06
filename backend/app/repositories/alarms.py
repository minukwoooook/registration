"""ALARM_RULE, ALARM_RULE_DAY and NOTI_LOG (spec.md → Milestone 알람)."""

from dataclasses import dataclass

import oracledb


@dataclass
class RuleRow:
    id: int
    system_id: int
    product_type: str
    milestone: str
    days: tuple[int, ...]  # largest first


def _rows(conn: oracledb.Connection, where: str = "", **binds) -> list[RuleRow]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT r.RULE_ID, r.SYSTEM_ID, r.PRODUCT_TYPE_CODE, r.MS_CODE, d.DAYS_BEFORE"
            " FROM R_ALARM_RULE r LEFT JOIN R_ALARM_RULE_DAY d ON d.RULE_ID = r.RULE_ID"
            f" {where} ORDER BY r.PRODUCT_TYPE_CODE, r.MS_CODE, r.RULE_ID, d.DAYS_BEFORE DESC",
            binds,
        )
        rows: dict[int, RuleRow] = {}
        for rid, sid, pt, ms, n in cur.fetchall():
            row = rows.setdefault(rid, RuleRow(rid, sid, pt, ms, ()))
            if n is not None:
                row.days += (n,)
    return list(rows.values())


def list_all(conn: oracledb.Connection) -> list[RuleRow]:
    return _rows(conn)


def list_for(conn: oracledb.Connection, system_id: int) -> list[RuleRow]:
    return _rows(conn, "WHERE r.SYSTEM_ID = :s", s=system_id)


def get(conn: oracledb.Connection, rule_id: int) -> RuleRow | None:
    found = _rows(conn, "WHERE r.RULE_ID = :r", r=rule_id)
    return found[0] if found else None


def insert(conn: oracledb.Connection, system_id: int, product_type: str, ms: str, by: str) -> int:
    with conn.cursor() as cur:
        new_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_ALARM_RULE (SYSTEM_ID, PRODUCT_TYPE_CODE, MS_CODE, CREATED_BY,"
            " UPDATED_BY) VALUES (:s, :p, :m, :u, :u) RETURNING RULE_ID INTO :new_id",
            s=system_id,
            p=product_type,
            m=ms,
            u=by,
            new_id=new_id,
        )
        return new_id.getvalue()[0]


def update(conn: oracledb.Connection, rule_id: int, product_type: str, ms: str, by: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_ALARM_RULE SET PRODUCT_TYPE_CODE = :p, MS_CODE = :m, UPDATED_BY = :u,"
            " UPDATED_AT = SYSTIMESTAMP WHERE RULE_ID = :r",
            p=product_type,
            m=ms,
            u=by,
            r=rule_id,
        )


def set_days(conn: oracledb.Connection, rule_id: int, days: list[int], by: str) -> None:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_ALARM_RULE_DAY WHERE RULE_ID = :r", r=rule_id)
        cur.executemany(
            "INSERT INTO R_ALARM_RULE_DAY (RULE_ID, DAYS_BEFORE, CREATED_BY, UPDATED_BY)"
            " VALUES (:r, :n, :u, :u)",
            [{"r": rule_id, "n": n, "u": by} for n in days],
        )


def delete(conn: oracledb.Connection, rule_id: int) -> None:
    with conn.cursor() as cur:
        for table in ("R_NOTI_LOG", "R_ALARM_RULE_DAY", "R_ALARM_RULE"):
            cur.execute(f"DELETE FROM {table} WHERE RULE_ID = :r", r=rule_id)


# --- NOTI_LOG --------------------------------------------------------------------------------


def sent_steps(conn: oracledb.Connection, rule_id: int) -> dict[tuple[int, int | None], set[int]]:
    """(Project, Revision) -> the steps already mailed for a rule (to anyone)."""
    out: dict[tuple[int, int | None], set[int]] = {}
    with conn.cursor() as cur:
        cur.execute(
            "SELECT DISTINCT PROJECT_ID, REVISION_ID, DAYS_BEFORE FROM R_NOTI_LOG"
            " WHERE RULE_ID = :r",
            r=rule_id,
        )
        for p, rev, n in cur.fetchall():
            out.setdefault((p, rev), set()).add(n)
    return out


def logged_users(
    conn: oracledb.Connection, rule_id: int, project_id: int, revision_id: int | None, n: int
) -> set[str]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT USER_ID FROM R_NOTI_LOG WHERE RULE_ID = :r AND PROJECT_ID = :p"
            " AND DECODE(REVISION_ID, :rev, 1, 0) = 1 AND DAYS_BEFORE = :n",
            r=rule_id,
            p=project_id,
            rev=revision_id,
            n=n,
        )
        return {r[0] for r in cur.fetchall()}


def log(
    conn: oracledb.Connection,
    rule_id: int,
    project_id: int,
    revision_id: int | None,
    n: int,
    user_id: str,
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_NOTI_LOG (RULE_ID, PROJECT_ID, REVISION_ID, DAYS_BEFORE, USER_ID,"
            " CREATED_BY, UPDATED_BY) VALUES (:r, :p, :rev, :n, :u, 'SYSTEM', 'SYSTEM')",
            r=rule_id,
            p=project_id,
            rev=revision_id,
            n=n,
            u=user_id,
        )
