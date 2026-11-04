"""Draft, publish, versions and display edits (ADR-0008)."""

import oracledb
from fastapi import APIRouter, Depends, Response

from app.api.systems import system_or_404
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.systems import (
    Definition,
    DisplayPatch,
    PublishIn,
    PublishOut,
    VersionApplyIn,
    VersionApplyOut,
    VersionApplyPreviewIn,
    VersionApplyPreviewOut,
    VersionDefinitionOut,
    VersionSummary,
)
from app.repositories import versioning as repo
from app.services import version_apply
from app.services import versioning as service

router = APIRouter()


@router.post("/systems/{system_id}/draft", response_model=VersionDefinitionOut, status_code=201)
def create_draft(
    system_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    return service.view_version(conn, service.create_draft(conn, system_id, user.user_id))


@router.get("/systems/{system_id}/draft", response_model=VersionDefinitionOut)
def get_draft(system_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    system_or_404(conn, system_id)
    return service.view_draft(conn, system_id)


@router.put("/systems/{system_id}/draft", response_model=VersionDefinitionOut)
def save_draft(
    system_id: int,
    body: Definition,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    s = system_or_404(conn, system_id)
    service.save_draft(conn, system_id, s.scope, body, user.user_id)
    return service.view_draft(conn, system_id)


@router.delete("/systems/{system_id}/draft", status_code=204)
def discard_draft(system_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    system_or_404(conn, system_id)
    service.discard_draft(conn, system_id)
    return Response(status_code=204)


@router.post("/systems/{system_id}/draft/publish", response_model=PublishOut)
def publish(
    system_id: int,
    body: PublishIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    s = system_or_404(conn, system_id)
    return service.publish(conn, system_id, s.scope, body.note, user.user_id)


@router.get("/systems/{system_id}/versions", response_model=list[VersionSummary])
def list_versions(system_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    system_or_404(conn, system_id)
    return repo.list_versions(conn, system_id)


@router.get("/versions/{version_id}", response_model=VersionDefinitionOut)
def get_version(version_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return service.view_version(conn, version_id)


@router.post("/versions/{version_id}/apply-preview", response_model=VersionApplyPreviewOut)
def apply_preview(
    version_id: int,
    body: VersionApplyPreviewIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return version_apply.preview(conn, version_id, body, user)


@router.post("/versions/{version_id}/apply", response_model=VersionApplyOut)
def apply(
    version_id: int,
    body: VersionApplyIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return version_apply.apply(conn, version_id, body, user)


@router.patch("/versions/{version_id}/display", response_model=VersionDefinitionOut)
def patch_display(
    version_id: int,
    body: DisplayPatch,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    service.patch_display(conn, version_id, body, user.user_id)
    return service.view_version(conn, version_id)
