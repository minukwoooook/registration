"""Revisions: add, rename (history), delete. Names are normalized ('evt 1' → 'EVT1').
A Revision does not move any default support end: that is the Project's PRA Date (ADR-0028)."""

import oracledb
from fastapi import APIRouter, Depends, Response

from app.api.errors import ApiError
from app.api.projects import project_or_404
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.engine.project_rules import normalize_revision, revision_name_fits
from app.models.projects import RevisionIn, RevisionOut, RevisionPatch
from app.models.registrations import DeleteDryRun
from app.repositories import revisions
from app.repositories.revisions import RevisionRow
from app.services import defaults, registrations

router = APIRouter()


def _name(raw: str) -> str:
    try:
        name = normalize_revision(raw)
    except ValueError:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "Enter a Revision name",
            [{"field": "name", "reason": "BLANK"}],
        ) from None
    if not revision_name_fits(name):
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "Revision names can be up to 50 bytes (UTF-8)",
            [{"field": "name", "reason": "TOO_LONG"}],
        )
    return name


def _taken() -> ApiError:
    return ApiError(409, "RULE_VIOLATION", "A Revision with this name exists")


def _out(r: RevisionRow) -> RevisionOut:
    return RevisionOut(id=r.id, name=r.name)


def _revision_or_404(conn: oracledb.Connection, revision_id: int) -> RevisionRow:
    r = revisions.get(conn, revision_id)
    if r is None:
        raise ApiError(404, "NOT_FOUND", "Revision not found")
    return r


@router.post("/projects/{project_id}/revisions", response_model=RevisionOut, status_code=201)
def add(
    project_id: int,
    body: RevisionIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    project_or_404(conn, project_id)
    name = _name(body.name)
    try:
        rid = revisions.insert(conn, project_id, name, user.user_id)
    except oracledb.IntegrityError:
        raise _taken() from None
    defaults.register_for_revision(conn, project_id, rid, user)
    return _out(_revision_or_404(conn, rid))


@router.patch("/revisions/{revision_id}", response_model=RevisionOut)
def update(
    revision_id: int,
    body: RevisionPatch,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    r = _revision_or_404(conn, revision_id)
    changes = body.model_dump(exclude_unset=True)
    if changes.get("name") is not None:
        new_name = _name(body.name)
        if new_name != r.name:
            revisions.record_rename(conn, r.id, r.name, new_name, user.user_id)
            r.name = new_name
    try:
        revisions.update(conn, r, user.user_id)
    except oracledb.IntegrityError:
        raise _taken() from None
    return _out(r)


@router.delete("/revisions/{revision_id}", response_model=DeleteDryRun | None)
def delete(
    revision_id: int,
    dryRun: bool = False,  # noqa: N803 (query parameter name)
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    """Deletes the Revision with its PR Registrations, only if the requester may delete them."""
    _revision_or_404(conn, revision_id)
    plan = registrations.dry_run(conn, "g.REVISION_ID = :r", user, r=revision_id)
    if dryRun:
        return plan
    registrations.delete_with(conn, plan, user.user_id)
    revisions.delete(conn, revision_id)
    return Response(status_code=204)
