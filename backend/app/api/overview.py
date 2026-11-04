"""GET /overview: S1 Project System 현황 (screen-level read, ADR-0018)."""

from typing import Literal

import oracledb
from fastapi import APIRouter, Depends, Query

from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.overview import OverviewOut
from app.services import overview as service

router = APIRouter()


@router.get("/overview", response_model=OverviewOut)
def get_overview(
    view: Literal["project", "system"] = "project",
    team: Literal["mine", "all"] = "all",
    status: Literal["ongoing", "all"] = "ongoing",
    system: int | None = None,
    system_group: str | None = Query(None, alias="systemGroup"),  # __NONE__ = unclassified
    q: str = "",
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.overview(conn, user, view, team, status, system, q, system_group)
