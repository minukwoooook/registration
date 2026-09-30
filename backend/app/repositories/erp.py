"""V_ERP_PROJECT, V_ERP_MILESTONE: read-only ERP views (ADR-0003)."""

from datetime import date

import oracledb

from app.models.projects import ErpProjectOut

MAX_RESULTS = 20

_SELECT = (
    "SELECT e.PROJECT_CODE, e.PROJECT_NAME, e.PLM_CODE, e.PLM_NAME, e.PRODUCT_TYPE, e.BOI_CODE,"
    " p.PROJECT_ID FROM V_ERP_PROJECT e LEFT JOIN PROJECT p ON p.PROJECT_CODE = e.PROJECT_CODE"
)


def _out(r) -> ErpProjectOut:
    return ErpProjectOut(
        code=r[0],
        name=r[1],
        plm_code=r[2],
        plm_name=r[3],
        product_type=r[4],
        boi_code=r[5],
        registered_project_id=r[6],
    )


def search(conn: oracledb.Connection, q: str) -> list[ErpProjectOut]:
    with conn.cursor() as cur:
        cur.execute(
            f"{_SELECT} WHERE UPPER(e.PROJECT_CODE) LIKE '%' || UPPER(:q) || '%'"
            " OR UPPER(e.PROJECT_NAME) LIKE '%' || UPPER(:q) || '%'"
            " ORDER BY e.PROJECT_CODE FETCH FIRST :n ROWS ONLY",
            q=q,
            n=MAX_RESULTS,
        )
        return [_out(r) for r in cur.fetchall()]


def get(conn: oracledb.Connection, code: str) -> ErpProjectOut | None:
    with conn.cursor() as cur:
        cur.execute(f"{_SELECT} WHERE e.PROJECT_CODE = :c", c=code)
        row = cur.fetchone()
    return _out(row) if row else None


def milestones(conn: oracledb.Connection, code: str) -> list[tuple[str, str, date | None]]:
    """(ERP revision name as stored, milestone code, date), by date."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT REVISION, MS_CODE, MS_DATE FROM V_ERP_MILESTONE WHERE PROJECT_CODE = :c"
            " ORDER BY MS_DATE NULLS LAST, MS_CODE",
            c=code,
        )
        return [(r[0], r[1], r[2].date() if r[2] else None) for r in cur.fetchall()]
