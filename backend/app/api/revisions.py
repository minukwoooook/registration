"""Revisions: add, rename (history), MTO, delete. Names are normalized ('evt 1' → 'EVT1')."""

import oracledb
from fastapi import APIRouter, Depends, Response

from app.api.errors import ApiError
from app.api.projects import project_or_404
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.engine.project_rules import normalize_revision
from app.models.projects import RevisionIn, RevisionOut, RevisionPatch
from app.repositories import revisions
from app.repositories.revisions import RevisionRow

router = APIRouter()


def _name(raw: str) -> str:
    try:
        return normalize_revision(raw)
    except ValueError:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "Revision 이름을 입력하세요",
            [{"field": "name", "reason": "BLANK"}],
        ) from None


def _taken() -> ApiError:
    return ApiError(409, "RULE_VIOLATION", "이미 있는 Revision 이름입니다")


def _out(r: RevisionRow) -> RevisionOut:
    return RevisionOut(id=r.id, name=r.name, mto=r.mto)


def _revision_or_404(conn: oracledb.Connection, revision_id: int) -> RevisionRow:
    r = revisions.get(conn, revision_id)
    if r is None:
        raise ApiError(404, "NOT_FOUND", "Revision이 없습니다")
    return r


@router.post("/projects/{project_id}/revisions", response_model=RevisionOut, status_code=201)
def add(
    project_id: int,
    body: RevisionIn,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    # P4 recomputes the Project's P Registrations; P7 adds PR Default Systems.
    project_or_404(conn, project_id)
    name = _name(body.name)
    try:
        rid = revisions.insert(conn, project_id, name, body.mto, user.user_id)
    except oracledb.IntegrityError:
        raise _taken() from None
    return _out(_revision_or_404(conn, rid))


@router.patch("/revisions/{revision_id}", response_model=RevisionOut)
def update(
    revision_id: int,
    body: RevisionPatch,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    r = _revision_or_404(conn, revision_id)
    changes = body.model_dump(exclude_unset=True)
    if changes.get("name") is not None:
        new_name = _name(body.name)
        if new_name != r.name:
            revisions.record_rename(conn, r.id, r.name, new_name, user.user_id)
            r.name = new_name
    if "mto" in changes:
        r.mto = body.mto
    try:
        revisions.update(conn, r, user.user_id)
    except oracledb.IntegrityError:
        raise _taken() from None
    return _out(r)


@router.delete("/revisions/{revision_id}", status_code=204)
def delete(
    revision_id: int,
    conn: oracledb.Connection = Depends(get_conn),
    _: CurrentUser = Depends(current_user),
):
    # Registrations arrive in P4, which completes the delete rule.
    _revision_or_404(conn, revision_id)
    revisions.delete(conn, revision_id)
    return Response(status_code=204)
