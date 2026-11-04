"""S12 System 기준 화면 (GET /systems/{id}/registrations, /compare): any signed-in user."""

import oracledb
from fastapi import APIRouter, Depends

from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.system_view import CompareOut, RegistrationListOut
from app.services import system_view as service

router = APIRouter(prefix="/systems")


@router.get("/{system_id}/registrations", response_model=RegistrationListOut)
def registrations(
    system_id: int,
    team: str = "all",
    status: str | None = None,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.registration_list(conn, system_id, team, status or None, user)


@router.get("/{system_id}/compare", response_model=CompareOut)
def compare(
    system_id: int,
    regs: str = "",
    base: int | None = None,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.compare_values(conn, system_id, regs, base, user)
