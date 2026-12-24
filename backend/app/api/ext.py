"""/api/v1/ext/*: the read-only API API Clients call with API Tokens (ADR-0041, ADR-0050).

No X-User-Id: callers are systems or people outside the portal. The tokens are not the internal job
token. During the move to tokens the shared key still opens it as the LEGACY client.
"""

from datetime import datetime

import oracledb
from fastapi import APIRouter, Depends, Header, Query, Request

from app import clock
from app.api.errors import ApiError
from app.db import get_conn
from app.logging_config import set_user
from app.models.ext import (
    ExtInputs,
    ExtProjectList,
    ExtProjectSystems,
    ExtRegistrationList,
    ExtRegistrationOne,
    ExtStatusFilter,
    ExtSystemList,
)
from app.services import ext as service
from app.services import ext_auth
from app.services.project_ref import ProjectRef


def require_key(request: Request, authorization: str | None = Header(default=None)) -> None:
    """Its own short connection: the endpoint's transaction must start with SET TRANSACTION READ
    ONLY. The caller goes to request.state for the call record (app.api.ext_call_log)."""
    with request.app.state.pool.acquire() as conn:
        caller = ext_auth.authenticate(
            conn, authorization, request.app.state.settings.external_api_token, clock.today()
        )
    request.state.ext_caller = caller
    if caller.client_id is not None:
        set_user(f"ext-client:{caller.client_id}")
    if not caller.ok:
        raise ApiError(401, "UNAUTHENTICATED", "A valid API token is required")


router = APIRouter(prefix="/ext/systems/{system_code}", dependencies=[Depends(require_key)])
projects_router = APIRouter(prefix="/ext/projects", dependencies=[Depends(require_key)])
systems_router = APIRouter(prefix="/ext/systems", dependencies=[Depends(require_key)])


@systems_router.get("", response_model=ExtSystemList)
def list_systems(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return service.system_list(conn)


@projects_router.get("", response_model=ExtProjectList)
def list_projects(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return service.projects(conn)


@projects_router.get("/systems", response_model=ExtProjectSystems)
def list_project_systems(
    project_id: int | None = Query(None, alias="projectId"),
    plm_code: str | None = Query(None, alias="plmCode"),
    project_code: str | None = Query(None, alias="projectCode"),
    project_name: str | None = Query(None, alias="projectName"),
    status: list[ExtStatusFilter] | None = Query(None),
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    """The Systems one Project is registered on; no status = every status (P9zzo)."""
    ref = ProjectRef(project_id, plm_code, project_code, project_name)
    return service.project_systems(conn, ref, status)


@router.get("/registrations", response_model=ExtRegistrationList)
def list_registrations(
    system_code: str,
    status: list[ExtStatusFilter] | None = Query(None),
    updated_since: datetime | None = Query(None, alias="updatedSince"),
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    return service.registrations(conn, system_code, status, updated_since)


@router.get("/registration", response_model=ExtRegistrationOne)
def find_registration(
    system_code: str,
    project_id: int | None = Query(None, alias="projectId"),
    plm_code: str | None = Query(None, alias="plmCode"),
    project_code: str | None = Query(None, alias="projectCode"),
    project_name: str | None = Query(None, alias="projectName"),
    revision: str | None = None,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    """One Registration, its Project named by exactly one key (ADR-0044)."""
    ref = ProjectRef(project_id, plm_code, project_code, project_name)
    return service.registration(conn, system_code, ref, revision)


@router.get("/registrations/{project_code}", response_model=ExtRegistrationOne)
def get_registration(
    system_code: str,
    project_code: str,
    revision: str | None = None,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    """Kept for callers by code; ambiguous when products share the code (ADR-0044)."""
    return service.registration(conn, system_code, ProjectRef(project_code=project_code), revision)


@router.get("/inputs", response_model=ExtInputs)
def list_inputs(system_code: str, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return service.inputs(conn, system_code)
