"""/admin/systems: basic info and owners (not versioned, saved at once)."""

import oracledb
from fastapi import APIRouter, Depends, Response

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.systems import OwnersPut, SystemIn, SystemOut, SystemPatch
from app.repositories import registrations, users
from app.repositories import systems as repo
from app.services import predecessors as predecessors_service
from app.services import versioning as versioning_service

router = APIRouter(prefix="/systems")


def system_or_404(conn: oracledb.Connection, system_id: int) -> SystemOut:
    s = repo.get(conn, system_id)
    if s is None:
        raise ApiError(404, "NOT_FOUND", "System이 없습니다")
    return s


@router.get("", response_model=list[SystemOut])
def list_systems(conn: oracledb.Connection = Depends(get_conn)):
    return repo.list_all(conn)


@router.post("", response_model=SystemOut, status_code=201)
def create_system(
    body: SystemIn,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    try:
        system_id = repo.insert(conn, body, user.user_id)
    except oracledb.IntegrityError:
        raise ApiError(409, "RULE_VIOLATION", "이미 있는 System Code입니다") from None
    versioning_service.create_draft(conn, system_id, user.user_id)  # with the common Section
    return system_or_404(conn, system_id)


@router.get("/{system_id}", response_model=SystemOut)
def get_system(system_id: int, conn: oracledb.Connection = Depends(get_conn)):
    return system_or_404(conn, system_id)


@router.patch("/{system_id}", response_model=SystemOut)
def update_system(
    system_id: int,
    body: SystemPatch,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    s = system_or_404(conn, system_id)
    changes = body.model_dump(exclude_unset=True)
    if body.scope is not None and body.scope != s.scope:
        if registrations.system_has_registrations(conn, system_id):
            raise ApiError(
                409, "RULE_VIOLATION", "등록 건이 있는 System은 Scope를 바꿀 수 없습니다"
            )
        predecessors_service.check_scope(conn, system_id, body.scope)
        versioning_service.check_scope_change(conn, system_id, body.scope)
    for field in ("system_name", "scope", "use"):
        if changes.get(field) is not None:
            setattr(s, field, changes[field])
    if "description" in changes:
        s.description = body.description
    repo.update(conn, s, user.user_id)
    return system_or_404(conn, system_id)


@router.put("/{system_id}/owners", response_model=SystemOut)
def put_owners(
    system_id: int,
    body: OwnersPut,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    unknown = users.missing(conn, body.user_ids)
    if unknown:
        fields = [{"field": "userIds", "reason": "UNKNOWN_USER", "detail": u} for u in unknown]
        raise ApiError(400, "VALIDATION_FAILED", "없는 사용자입니다", fields)
    repo.set_owners(conn, system_id, body.user_ids, user.user_id)
    return system_or_404(conn, system_id)


@router.delete("/{system_id}", status_code=204)
def delete_system(system_id: int, conn: oracledb.Connection = Depends(get_conn)):
    system_or_404(conn, system_id)
    if registrations.system_has_registrations(conn, system_id):
        raise ApiError(409, "RULE_VIOLATION", "등록 건이 있는 System은 삭제할 수 없습니다")
    predecessors_service.check_delete(conn, system_id)  # also drops its own predecessor list
    repo.delete(conn, system_id)
    return Response(status_code=204)
