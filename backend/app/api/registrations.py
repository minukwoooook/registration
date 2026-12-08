"""Registrations (S4, S5, S5-E): create, form, value save, support period, System candidates."""

import oracledb
from fastapi import APIRouter, Depends, Query, Response

from app.api.projects import project_or_404
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.registrations import (
    CopyPreviewIn,
    CopyPreviewOut,
    CopySource,
    CreateOut,
    EmbedLookupOut,
    EmbedRegistrationIn,
    FormOut,
    HistoryOut,
    RegDeleteOut,
    RegistrationIn,
    SaveOut,
    StatusOut,
    SupportPeriodPatch,
    SystemCandidate,
    ValuesPatch,
)
from app.models.sync import RegistrationSyncOut
from app.services import copy_values, embed, hub, sync_results
from app.services import registrations as service
from app.services.project_ref import ProjectRef

router = APIRouter()


@router.post("/registrations", response_model=CreateOut, status_code=201)
def create(
    body: RegistrationIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.create(conn, body, user, body.origin)


@router.get("/registrations/{reg_id}/form", response_model=FormOut)
def get_form(
    reg_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.form(conn, reg_id, user)


@router.patch("/registrations/{reg_id}/values", response_model=SaveOut)
def save_values(
    reg_id: int,
    body: ValuesPatch,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.save_values(conn, reg_id, body, user)


@router.get("/registrations/{reg_id}/history", response_model=HistoryOut)
def history(
    reg_id: int,
    cursor: str | None = None,
    limit: int = Query(50, ge=1, le=200),
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    return service.history(conn, reg_id, cursor, limit)


@router.get("/registrations/{reg_id}/sync", response_model=RegistrationSyncOut)
def sync_status(reg_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return sync_results.registration_sync(conn, reg_id)


@router.post("/registrations/{reg_id}/deactivate", response_model=StatusOut)
def deactivate(
    reg_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.set_deactivated(conn, reg_id, True, user)


@router.post("/registrations/{reg_id}/reactivate", response_model=StatusOut)
def reactivate(
    reg_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.set_deactivated(conn, reg_id, False, user)


@router.delete(
    "/registrations/{reg_id}",
    response_model=RegDeleteOut,
    responses={204: {"description": "Deleted"}},
)
def delete(
    reg_id: int,
    dryRun: bool = False,  # noqa: N803 (query parameter name)
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    plan = service.delete_one(conn, reg_id, user, dry_run_only=dryRun)
    return plan if dryRun else Response(status_code=204)


@router.get("/registrations/{reg_id}/copy-sources", response_model=list[CopySource])
def copy_sources(
    reg_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return copy_values.sources(conn, reg_id, user)


@router.post("/registrations/{reg_id}/copy-preview", response_model=CopyPreviewOut)
def copy_preview(
    reg_id: int,
    body: CopyPreviewIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return copy_values.preview(conn, reg_id, body.source_id, user)


@router.patch("/registrations/{reg_id}", response_model=SaveOut)
def set_support_period(
    reg_id: int,
    body: SupportPeriodPatch,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.set_support_period(conn, reg_id, body, user)


@router.get("/systems/{system_id}/new-form", response_model=FormOut)
def new_form(
    system_id: int,
    projectId: int,  # noqa: N803 (query parameter name)
    revisionId: int | None = None,  # noqa: N803
    revisionName: str | None = None,  # noqa: N803 (a Revision not added yet, S5-E)
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.new_form(conn, system_id, projectId, revisionId, user, revisionName)


@router.get("/projects/{project_id}/system-candidates", response_model=list[SystemCandidate])
def system_candidates(
    project_id: int,
    revisionId: int | None = None,  # noqa: N803
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    """S4: published Systems (in use, or already registered here) with recommendations."""
    project_or_404(conn, project_id)
    return hub.system_candidates(conn, project_id, revisionId, user.user_id)


@router.get("/embed/registration", response_model=EmbedLookupOut)
def embed_lookup(
    systemCode: str,  # noqa: N803 (query parameter name)
    projectId: int | None = None,  # noqa: N803
    plmCode: str | None = None,  # noqa: N803
    projectCode: str | None = None,  # noqa: N803
    projectName: str | None = None,  # noqa: N803
    revisionName: str | None = None,  # noqa: N803
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    """S5-E: where a System page popup leads. Writes nothing (ADR-0037). The Project is named
    by exactly one key (ADR-0044)."""
    ref = ProjectRef(projectId, plmCode, projectCode, projectName)
    return embed.lookup(conn, ref, systemCode, revisionName)


@router.post("/embed/registrations", response_model=CreateOut, status_code=201)
def embed_create(
    body: EmbedRegistrationIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    """S5-E save into a Revision not added yet: Revision, its PR Default Systems, the target."""
    return embed.create(conn, body, user)
