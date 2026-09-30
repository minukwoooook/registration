"""GET /lookups: reference data every screen may need (any signed-in user)."""

import oracledb
from fastapi import APIRouter, Depends

from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.admin import LookupCode, LookupsOut
from app.repositories import codes, lookups, project_attr_defs, subcat_types

router = APIRouter()


@router.get("/lookups", response_model=LookupsOut)
def get_lookups(
    conn: oracledb.Connection = Depends(get_conn),
    _: CurrentUser = Depends(current_user),
):
    return LookupsOut(
        product_types=lookups.product_types(conn),
        codes={
            group: [LookupCode(code=c, name=n) for c, n in rows]
            for group, rows in codes.in_use_by_group(conn).items()
        },
        subcat_types=subcat_types.list_all(conn, in_use_only=True),
        input_type_attr_defs=lookups.input_type_attr_defs(conn),
        project_attr_defs=project_attr_defs.list_all(conn, in_use_only=True),
        teams=lookups.teams(conn),
    )
