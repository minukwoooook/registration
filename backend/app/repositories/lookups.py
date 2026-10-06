"""Reference tables read only for /lookups (PRODUCT_TYPE, INPUT_TYPE_ATTR_DEF)."""

import oracledb

from app.models.admin import InputTypeAttrDefOut, LookupCode
from app.repositories.rows import is_y


def product_types(conn: oracledb.Connection) -> list[LookupCode]:
    with conn.cursor() as cur:
        cur.execute("SELECT PRODUCT_TYPE_CODE, NAME FROM PRODUCT_TYPE ORDER BY PRODUCT_TYPE_CODE")
        return [LookupCode(code=r[0], name=r[1]) for r in cur.fetchall()]


def teams(conn: oracledb.Connection) -> list[LookupCode]:
    """Teams from the HR view (one row per team)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT TEAM_CODE, MAX(TEAM_NAME) FROM R_V_HR_USER"
            " GROUP BY TEAM_CODE ORDER BY TEAM_CODE"
        )
        return [LookupCode(code=r[0], name=r[1]) for r in cur.fetchall()]


def unknown_teams(conn: oracledb.Connection, team_codes: list[str]) -> list[str]:
    known = {t.code for t in teams(conn)}
    return [t for t in team_codes if t not in known]


def input_type_attr_defs(conn: oracledb.Connection) -> list[InputTypeAttrDefOut]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT INPUT_TYPE, ATTR_KEY, LABEL, VALUE_KIND, REQUIRED_YN, MULTI_YN, SORT_ORDER"
            " FROM R_INPUT_TYPE_ATTR_DEF ORDER BY INPUT_TYPE, SORT_ORDER, ATTR_KEY"
        )
        return [
            InputTypeAttrDefOut(
                input_type=r[0],
                attr_key=r[1],
                label=r[2],
                value_kind=r[3],
                required=is_y(r[4]),
                multi=is_y(r[5]),
                sort_order=r[6],
            )
            for r in cur.fetchall()
        ]
