"""/health: S6 시스템 현황 — running checks (spec.md → 시스템 현황 (Health Check) 페이지)."""

from typing import Literal

import oracledb
from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.health import CheckOut, HealthHistoryOut, HeatmapOut, JobStarted
from app.services import health as service
from app.services import heatmap, job_runner

router = APIRouter(prefix="/health")


def _ids(text: str) -> set[int]:
    try:
        return {int(x) for x in text.split(",") if x.strip()}
    except ValueError:
        raise ApiError(400, "VALIDATION_FAILED", "Invalid id list") from None


@router.get("/heatmap", response_model=HeatmapOut)
def get_heatmap(
    view: Literal["project", "revision"] = "project",
    team: Literal["mine", "all"] = "all",
    status: Literal["ongoing", "all"] = "ongoing",
    state: Literal["ERROR", "WARNING", "INCOMPLETE", "OK", "DONE", "DEACTIVATED"] | None = None,
    project_ids: str = Query("", alias="projectIds"),
    system_ids: str = Query("", alias="systemIds"),
    system_group: str | None = Query(None, alias="systemGroup"),  # __NONE__ = unclassified
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return heatmap.heatmap(
        conn, user, view, team, status, state, _ids(project_ids), _ids(system_ids), system_group
    )


@router.post("/run-all", response_model=JobStarted, status_code=202)
def run_all(
    request: Request,
    background: BackgroundTasks,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    """Every check in the background; a check already running is joined (D6)."""
    job_id, new = job_runner.start(conn, "HEALTH_ALL", user.user_id)
    if new:  # background tasks run after the commit, so the job's connection sees the JOB_RUN row
        link_base = request.app.state.settings.mail_link_base

        def work(job_conn, started, checked):
            service.run_all(job_conn, link_base, user.user_id, started, checked)

        background.add_task(job_runner.execute, request.app.state.pool, job_id, work)
    return JobStarted(job_id=job_id)


@router.get("/{reg_id}/history", response_model=HealthHistoryOut)
def history(
    reg_id: int,
    cursor: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    return service.history(conn, reg_id, cursor, limit)


@router.post("/{reg_id}/run", response_model=CheckOut)
def run_one(
    reg_id: int,
    request: Request,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.run_one(conn, reg_id, request.app.state.settings.mail_link_base, user.user_id)
