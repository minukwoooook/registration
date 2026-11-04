"""GET /lookups: reference data every screen may need (any signed-in user)."""

import oracledb
from fastapi import APIRouter, Depends

from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.admin import LookupCode, LookupsOut, LookupSystem
from app.repositories import codes, lookups, project_attr_defs, subcat_types, systems

router = APIRouter()


@router.get("/lookups", response_model=LookupsOut)
def get_lookups(
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    _: CurrentUser = Depends(current_user),
):
    all_systems = systems.list_all(conn)
    groups = {s.system_group for s in all_systems if s.system_group is not None}
    return LookupsOut(
        systems=[
            LookupSystem(system_id=s.id, name=s.system_name, scope=s.scope, group=s.system_group)
            for s in all_systems
            if s.latest_version_id is not None
        ],
        system_groups=sorted(groups, key=lambda g: (g.casefold(), g)),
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
