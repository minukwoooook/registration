"""CODE. A group is read-only (SYSTEM_YN='Y') when any of its codes is a system code."""

import oracledb

from app.models.admin import CodeGroupOut, CodeIn, CodeOut
from app.repositories.rows import is_y, yn


def list_groups(conn: oracledb.Connection) -> list[CodeGroupOut]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT CODE_GROUP, CODE, CODE_NAME, SORT_ORDER, USE_YN, SYSTEM_YN FROM R_CODE"
            " ORDER BY CODE_GROUP, SORT_ORDER, CODE"
        )
        groups: dict[str, CodeGroupOut] = {}
        for group, code, name, sort, use, system in cur.fetchall():
            g = groups.setdefault(group, CodeGroupOut(group=group, system_yn=False, codes=[]))
            g.system_yn = g.system_yn or is_y(system)
            g.codes.append(CodeOut(code=code, name=name, sort_order=sort, use=is_y(use)))
    return list(groups.values())


def is_system_group(conn: oracledb.Connection, group: str) -> bool:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT COUNT(*) FROM R_CODE WHERE CODE_GROUP = :g AND SYSTEM_YN = 'Y'", g=group
        )
        return cur.fetchone()[0] > 0


def replace_group(conn: oracledb.Connection, group: str, codes: list[CodeIn], user_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM R_CODE WHERE CODE_GROUP = :g", g=group)
        cur.executemany(
            "INSERT INTO R_CODE (CODE_GROUP, CODE, CODE_NAME, SORT_ORDER, USE_YN, CREATED_BY,"
            " UPDATED_BY) VALUES (:g, :code, :name, :sort, :use, :u, :u)",
            [
                {
                    "g": group,
                    "code": c.code,
                    "name": c.name,
                    "sort": c.sort_order,
                    "use": yn(c.use),
                    "u": user_id,
                }
                for c in codes
            ],
        )


def in_use_by_group(conn: oracledb.Connection) -> dict[str, list[tuple[str, str]]]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT CODE_GROUP, CODE, CODE_NAME FROM R_CODE WHERE USE_YN = 'Y'"
            " ORDER BY CODE_GROUP, SORT_ORDER, CODE"
        )
        out: dict[str, list[tuple[str, str]]] = {}
        for group, code, name in cur.fetchall():
            out.setdefault(group, []).append((code, name))
    return out
