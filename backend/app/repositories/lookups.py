"""Reference tables read only for /lookups (PRODUCT_TYPE, INPUT_TYPE_ATTR_DEF)."""

import oracledb

from app.models.admin import InputTypeAttrDefOut, LookupCode
from app.repositories.rows import is_y


def product_types(conn: oracledb.Connection) -> list[LookupCode]:
    with conn.cursor() as cur:
        cur.execute("SELECT PRODUCT_TYPE_CODE, NAME FROM PRODUCT_TYPE ORDER BY PRODUCT_TYPE_CODE")
        return [LookupCode(code=r[0], name=r[1]) for r in cur.fetchall()]


def input_type_attr_defs(conn: oracledb.Connection) -> list[InputTypeAttrDefOut]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT INPUT_TYPE, ATTR_KEY, LABEL, VALUE_KIND, REQUIRED_YN, MULTI_YN, SORT_ORDER"
            " FROM INPUT_TYPE_ATTR_DEF ORDER BY INPUT_TYPE, SORT_ORDER, ATTR_KEY"
        )
        return [
            InputTypeAttrDefOut(
                input_type=r[0], attr_key=r[1], label=r[2], value_kind=r[3],
                required=is_y(r[4]), multi=is_y(r[5]), sort_order=r[6],
            )
            for r in cur.fetchall()
        ]
