"""SYS_SYSTEM and SYS_OWNER."""

import oracledb

from app.models.systems import Owner, RegCounts, SyncSummary, SystemIn, SystemOut
from app.repositories.rows import is_y, yn

_SELECT = """
SELECT s.SYSTEM_ID, s.SYSTEM_CODE, s.SYSTEM_NAME, s.DESCRIPTION, s.SCOPE, s.USE_YN,
       s.UPDATED_BY, s.UPDATED_AT,
       (SELECT MAX(v.SYS_VERSION_ID) KEEP (DENSE_RANK LAST ORDER BY v.VERSION_NO)
          FROM R_SYS_VERSION v WHERE v.SYSTEM_ID = s.SYSTEM_ID AND v.STATE = 'PUBLISHED'),
       (SELECT MAX(v.VERSION_NO)
          FROM R_SYS_VERSION v WHERE v.SYSTEM_ID = s.SYSTEM_ID AND v.STATE = 'PUBLISHED'),
       (SELECT MAX(v.SYS_VERSION_ID)
          FROM R_SYS_VERSION v WHERE v.SYSTEM_ID = s.SYSTEM_ID AND v.STATE = 'DRAFT'),
       CASE WHEN s.HEALTH_QUERY_ID IS NOT NULL AND s.HEALTH_USE_YN = 'Y' THEN 'Y' ELSE 'N' END,
       (SELECT COUNT(*) FROM R_REGISTRATION r
         WHERE r.SYSTEM_ID = s.SYSTEM_ID AND r.STATUS IN ('INCOMPLETE', 'IN_PROGRESS')),
       (SELECT COUNT(*) FROM R_REGISTRATION r WHERE r.SYSTEM_ID = s.SYSTEM_ID),
       s.SYSTEM_GROUP,
       s.SYNC_USE_YN, s.SYNC_STOP_AT,
       (SELECT COUNT(*) FROM R_SYNC_STATE t JOIN R_REGISTRATION r ON r.REG_ID = t.REG_ID
         WHERE t.SYSTEM_ID = s.SYSTEM_ID AND t.FAILED_YN = 'Y')
  FROM R_SYS_SYSTEM s
"""


def _owners(conn: oracledb.Connection, system_ids: list[int]) -> dict[int, list[Owner]]:
    out: dict[int, list[Owner]] = {sid: [] for sid in system_ids}
    if not system_ids:
        return out
    binds = {f"s{i}": sid for i, sid in enumerate(system_ids)}
    with conn.cursor() as cur:
        cur.execute(
            "SELECT o.SYSTEM_ID, o.USER_ID, NVL(u.USER_NAME, o.USER_ID) FROM R_SYS_OWNER o"
            " LEFT JOIN R_V_HR_USER u ON u.USER_ID = o.USER_ID"
            f" WHERE o.SYSTEM_ID IN ({', '.join(':' + k for k in binds)})"
            " ORDER BY o.SYSTEM_ID, o.USER_ID",
            binds,
        )
        for sid, uid, name in cur.fetchall():
            out[sid].append(Owner(user_id=uid, name=name))
    return out


def _rows(conn: oracledb.Connection, where: str = "", **binds) -> list[SystemOut]:
    with conn.cursor() as cur:
        cur.execute(f"{_SELECT} {where} ORDER BY s.SYSTEM_CODE", binds)
        rows = cur.fetchall()
    owners = _owners(conn, [r[0] for r in rows])
    return [
        SystemOut(
            id=r[0],
            system_code=r[1],
            system_name=r[2],
            system_group=r[14],
            description=r[3],
            scope=r[4],
            use=is_y(r[5]),
            updated_by=r[6],
            updated_at=r[7],
            latest_version_id=r[8],
            latest_version_no=r[9],
            draft_version_id=r[10],
            health_check=is_y(r[11]),
            registrations=RegCounts(ongoing=r[12], total=r[13]),
            sync=SyncSummary(use=is_y(r[15]), stopped=r[16] is not None, unresolved_failures=r[17]),
            owners=owners[r[0]],
        )
        for r in rows
    ]


def list_all(conn: oracledb.Connection) -> list[SystemOut]:
    return _rows(conn)


def get(conn: oracledb.Connection, system_id: int) -> SystemOut | None:
    found = _rows(conn, "WHERE s.SYSTEM_ID = :id", id=system_id)
    return found[0] if found else None


def get_by_code(conn: oracledb.Connection, code: str) -> SystemOut | None:
    found = _rows(conn, "WHERE s.SYSTEM_CODE = :c", c=code)
    return found[0] if found else None


def insert(conn: oracledb.Connection, s: SystemIn, user_id: str) -> int:
    with conn.cursor() as cur:
        new_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_SYS_SYSTEM (SYSTEM_CODE, SYSTEM_NAME, SYSTEM_GROUP, DESCRIPTION, SCOPE,"
            " CREATED_BY, UPDATED_BY) VALUES (:code, :name, :grp, :descr, :scope, :u, :u)"
            " RETURNING SYSTEM_ID INTO :new_id",
            code=s.system_code,
            name=s.system_name,
            grp=s.system_group,
            descr=s.description,
            scope=s.scope,
            u=user_id,
            new_id=new_id,
        )
        return new_id.getvalue()[0]


def update(conn: oracledb.Connection, s: SystemOut, user_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYSTEM_NAME = :name, SYSTEM_GROUP = :grp,"
            " DESCRIPTION = :descr, SCOPE = :scope, USE_YN = :use, UPDATED_BY = :u,"
            " UPDATED_AT = SYSTIMESTAMP WHERE SYSTEM_ID = :id",
            name=s.system_name,
            grp=s.system_group,
            descr=s.description,
            scope=s.scope,
            use=yn(s.use),
            u=user_id,
            id=s.id,
        )


def set_owners(conn: oracledb.Connection, system_id: int, user_ids: list[str], by: str) -> None:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_SYS_OWNER WHERE SYSTEM_ID = :id", id=system_id)
        cur.executemany(
            "INSERT INTO R_SYS_OWNER (SYSTEM_ID, USER_ID, CREATED_BY, UPDATED_BY)"
            " VALUES (:s, :u, :who, :who)",
            [{"s": system_id, "u": u, "who": by} for u in dict.fromkeys(user_ids)],
        )
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET UPDATED_BY = :who, UPDATED_AT = SYSTIMESTAMP"
            " WHERE SYSTEM_ID = :id",
            who=by,
            id=system_id,
        )


def delete(conn: oracledb.Connection, system_id: int) -> None:
    """Delete the System with everything that belongs only to it."""
    per_version = (
        "SYS_VERSION_ID IN (SELECT SYS_VERSION_ID FROM R_SYS_VERSION WHERE SYSTEM_ID = :id)"
    )
    per_rule = "RULE_ID IN (SELECT RULE_ID FROM R_ALARM_RULE WHERE SYSTEM_ID = :id)"
    statements = [
        "DELETE FROM R_PTYPE_DEFAULT_SYS WHERE SYSTEM_ID = :id",
        f"DELETE FROM R_NOTI_LOG WHERE {per_rule}",
        f"DELETE FROM R_ALARM_RULE_DAY WHERE {per_rule}",
        "DELETE FROM R_ALARM_RULE WHERE SYSTEM_ID = :id",
        f"DELETE FROM R_SYS_INPUT_OPTION WHERE {per_version}",
        f"DELETE FROM R_SYS_INPUT_ATTR WHERE {per_version}",
        f"DELETE FROM R_SYS_INPUT_VER WHERE {per_version}",
        f"DELETE FROM R_SYS_SECTION_VER WHERE {per_version}",
        "DELETE FROM R_SYS_VERSION WHERE SYSTEM_ID = :id",
        "DELETE FROM R_SYS_INPUT WHERE SYSTEM_ID = :id",
        "DELETE FROM R_SYS_SECTION WHERE SYSTEM_ID = :id",
        "DELETE FROM R_SYS_OWNER WHERE SYSTEM_ID = :id",
        "DELETE FROM R_SYS_SYSTEM WHERE SYSTEM_ID = :id",
    ]
    with conn.cursor() as cur:
        for sql in statements:
            cur.execute(sql, id=system_id)
