"""V_ERP_PROJECT, V_ERP_MILESTONE: read-only ERP views (ADR-0003)."""

from datetime import date

import oracledb

from app.models.projects import ErpProjectOut, RegisteredProject

MAX_RESULTS = 20

_SELECT = (
    "SELECT e.PROJECT_CODE, e.PROJECT_NAME, e.PLM_CODE, e.PLM_NAME, e.PRODUCT_TYPE, e.PRA_DATE"
    " FROM R_V_ERP_PROJECT e"
)


def _out(r) -> ErpProjectOut:
    return ErpProjectOut(
        code=r[0],
        name=r[1],
        plm_code=r[2],
        plm_name=r[3],
        product_type=r[4],
        pra_date=r[5].date() if r[5] else None,
    )


def _with_registered(conn: oracledb.Connection, rows: list[ErpProjectOut]) -> list[ErpProjectOut]:
    """Attach our Projects of each row's PLM code. Not a join: a row stays one row however
    many Projects share its PLM code (ADR-0048)."""
    codes = sorted({r.plm_code for r in rows if r.plm_code})
    if not codes:
        return rows
    binds = {f"c{i}": c for i, c in enumerate(codes)}
    found: dict[str, list[RegisteredProject]] = {}
    with conn.cursor() as cur:
        cur.execute(
            "SELECT PLM_CODE, PROJECT_ID, PROJECT_CODE, PROJECT_NAME FROM R_PROJECT"
            f" WHERE PLM_CODE IN ({', '.join(':' + k for k in binds)}) ORDER BY PROJECT_ID",
            binds,
        )
        for plm_code, pid, code, name in cur.fetchall():
            found.setdefault(plm_code, []).append(RegisteredProject(id=pid, code=code, name=name))
    for r in rows:
        r.registered_projects = found.get(r.plm_code, [])
    return rows


# Not PROJECT_CODE: ours may differ from the company's (P9m).
_MATCH = (
    " WHERE UPPER(e.PLM_NAME) LIKE '%' || UPPER(:q) || '%'"
    " OR UPPER(e.PROJECT_NAME) LIKE '%' || UPPER(:q) || '%'"
    " OR UPPER(e.PLM_CODE) LIKE '%' || UPPER(:q) || '%'"
)


def search(conn: oracledb.Connection, q: str) -> tuple[list[ErpProjectOut], int]:
    """The first MAX_RESULTS matching rows by code and PLM code (a code repeats for variants, the
    PLM code is unique), and how many match in all (empty q matches all)."""
    with conn.cursor() as cur:
        cur.execute(
            f"{_SELECT}{_MATCH} ORDER BY e.PROJECT_CODE, e.PLM_CODE FETCH FIRST :n ROWS ONLY",
            q=q,
            n=MAX_RESULTS,
        )
        items = [_out(r) for r in cur.fetchall()]
        cur.execute(f"SELECT COUNT(*) FROM R_V_ERP_PROJECT e{_MATCH}", q=q)
        total = cur.fetchone()[0]
    return _with_registered(conn, items), total


def exists(conn: oracledb.Connection, plm_code: str) -> bool:
    """Whether an ERP row has this PLM code: what makes a Project of ours ERP (ADR-0027)."""
    with conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_V_ERP_PROJECT WHERE PLM_CODE = :p", p=plm_code)
        return cur.fetchone()[0] > 0


def get_by_plm(conn: oracledb.Connection, plm_code: str | None) -> ErpProjectOut | None:
    """The ERP row a Project of ours is linked to: the one with our PLM code (ADR-0025)."""
    if not plm_code:
        return None
    with conn.cursor() as cur:
        cur.execute(f"{_SELECT} WHERE e.PLM_CODE = :p", p=plm_code)
        row = cur.fetchone()
    return _with_registered(conn, [_out(row)])[0] if row else None


def by_plm_name(conn: oracledb.Connection, plm_name: str) -> list[ErpProjectOut]:
    """The rows with this PLM name, ignoring case and outer spaces (P9zh)."""
    with conn.cursor() as cur:
        cur.execute(
            f"{_SELECT} WHERE UPPER(TRIM(e.PLM_NAME)) = UPPER(TRIM(:n))"
            " ORDER BY e.PROJECT_CODE, e.PLM_CODE",
            n=plm_name,
        )
        rows = [_out(r) for r in cur.fetchall()]
    return _with_registered(conn, rows)


def milestone_codes(conn: oracledb.Connection, product_type: str) -> list[str]:
    """Milestone codes the ERP Projects of a Product Type use (each type has its own scheme)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT DISTINCT m.MS_CODE FROM R_V_ERP_MILESTONE m"
            " JOIN R_V_ERP_PROJECT e ON e.PROJECT_CODE = m.PROJECT_CODE"
            " WHERE e.PRODUCT_TYPE = :t ORDER BY 1",
            t=product_type,
        )
        return [r[0] for r in cur.fetchall()]


def milestones_of_projects(
    conn: oracledb.Connection, project_id: int | None = None
) -> list[tuple[int, str, str, date]]:
    """(our Project id, ERP revision name as stored, milestone code, date) with a date, of one
    of our Projects or all of them."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT p.PROJECT_ID, m.REVISION, m.MS_CODE, m.MS_DATE FROM R_V_ERP_MILESTONE m"
            " JOIN R_PROJECT p ON p.PROJECT_CODE = m.PROJECT_CODE WHERE m.MS_DATE IS NOT NULL"
            " AND (:p IS NULL OR p.PROJECT_ID = :p)",
            p=project_id,
        )
        return [(r[0], r[1], r[2], r[3].date()) for r in cur.fetchall()]


def milestones(conn: oracledb.Connection, code: str) -> list[tuple[str, str, date | None]]:
    """(ERP revision name as stored, milestone code, date), by date."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT REVISION, MS_CODE, MS_DATE FROM R_V_ERP_MILESTONE WHERE PROJECT_CODE = :c"
            " ORDER BY MS_DATE NULLS LAST, MS_CODE",
            c=code,
        )
        return [(r[0], r[1], r[2].date() if r[2] else None) for r in cur.fetchall()]
