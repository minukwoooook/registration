"""/admin Sync routes of S8 beyond the definition itself (api.md → /admin/systems/{id}/sync-*,
/admin/registrations/{regId}/sync-*, /admin/sync-def-hist/{histId}). The definition is in
app.api.systems."""

from typing import Literal

import oracledb
from fastapi import APIRouter, Depends, Query

from app.api.systems import system_or_404
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.sync import (
    SyncHistEntry,
    SyncHistoryOut,
    SyncResumeOut,
    SyncRetryRegOut,
    SyncRunsOut,
    SyncStatesOut,
)
from app.services import sync_admin as service
from app.services import sync_results

router = APIRouter()


@router.post("/systems/{system_id}/sync-resume", response_model=SyncResumeOut)
def resume(
    system_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    service.resume(conn, system_id, user.user_id)
    return SyncResumeOut(system_id=system_id)


@router.post("/registrations/{reg_id}/sync-retry", response_model=SyncRetryRegOut, status_code=202)
def retry(
    reg_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    service.retry(conn, reg_id, user.user_id)
    return SyncRetryRegOut(registration_id=reg_id)


@router.get("/systems/{system_id}/sync-states", response_model=SyncStatesOut)
def states(
    system_id: int,
    result: Literal["fail"] | None = None,
    q: str | None = None,
    cursor: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    return sync_results.states(conn, system_id, user.team_code, result == "fail", q, cursor, limit)


@router.get("/registrations/{reg_id}/sync-runs", response_model=SyncRunsOut)
def runs(
    reg_id: int,
    cursor: str | None = None,
    limit: int = Query(20, ge=1, le=200),
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    return sync_results.runs(conn, reg_id, cursor, limit)


@router.get("/systems/{system_id}/sync-query/history", response_model=SyncHistoryOut)
def history(
    system_id: int,
    cursor: str | None = None,
    limit: int = Query(20, ge=1, le=200),
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    system_or_404(conn, system_id)
    return sync_results.history(conn, system_id, cursor, limit)


@router.get("/sync-def-hist/{hist_id}", response_model=SyncHistEntry)
def hist_one(hist_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return sync_results.hist_one(conn, hist_id)
