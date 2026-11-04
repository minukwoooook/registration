"""/admin/systems/{id}/pivot-sql: the owner's wide-format SQL (ADR-0015)."""

import oracledb
from fastapi import APIRouter, Depends, Query

from app.api.systems import system_or_404
from app.db import get_conn
from app.models.systems import PivotOut
from app.services import pivot_sql as service

router = APIRouter()


@router.get("/systems/{system_id}/pivot-sql", response_model=PivotOut)
def pivot_sql(
    system_id: int,
    version: int | None = None,
    section: str = "common",
    active_only: bool = Query(False, alias="activeOnly"),
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    system = system_or_404(conn, system_id)
    return service.pivot_sql(conn, system, version, section, active_only)
