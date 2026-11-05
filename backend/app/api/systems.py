"""/admin/systems: basic info and owners (not versioned, saved at once)."""

import oracledb
from fastapi import APIRouter, Depends, Query, Response

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.health import HealthBindsOut, HealthQueryOut, HealthQueryPut
from app.models.sync import SyncBindsOut, SyncQueryOut, SyncQueryPut, SyncTestIn, SyncTestOut
from app.models.systems import OwnersPut, SystemIn, SystemOut, SystemPatch
from app.repositories import admin_queries, registrations
from app.repositories import health as health_repo
from app.repositories import sync_query as sync_query_repo
from app.repositories import systems as repo
from app.services import health, sync_query
from app.services import predecessors as predecessors_service
from app.services import versioning as versioning_service

router = APIRouter(prefix="/systems")


def system_or_404(conn: oracledb.Connection, system_id: int) -> SystemOut:
    s = repo.get(conn, system_id)
    if s is None:
        raise ApiError(404, "NOT_FOUND", "System이 없습니다")
    return s


@router.get("", response_model=list[SystemOut])
def list_systems(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return repo.list_all(conn)


@router.post("", response_model=SystemOut, status_code=201)
def create_system(
    body: SystemIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    try:
        system_id = repo.insert(conn, body, user.user_id)
    except oracledb.IntegrityError:
        raise ApiError(409, "RULE_VIOLATION", "이미 있는 System Code입니다") from None
    versioning_service.create_draft(conn, system_id, user.user_id)  # with the common Section
    if body.owner_ids:
        repo.set_owners(conn, system_id, body.owner_ids, user.user_id)
    return system_or_404(conn, system_id)


@router.get("/{system_id}", response_model=SystemOut)
def get_system(system_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return system_or_404(conn, system_id)


@router.patch("/{system_id}", response_model=SystemOut)
def update_system(
    system_id: int,
    body: SystemPatch,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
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
    for field in ("system_name", "system_group", "scope", "use"):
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
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    # Knox IDs are saved as typed, without an HR check (ADR-0024).
    repo.set_owners(conn, system_id, body.user_ids, user.user_id)
    return system_or_404(conn, system_id)


@router.get("/{system_id}/health-query", response_model=HealthQueryOut)
def get_health_query(
    system_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    return health.get_query(conn, system_id, user.team_code)


@router.get("/{system_id}/health-query/binds", response_model=HealthBindsOut)
def get_health_binds(
    system_id: int,
    project_id: int | None = Query(default=None, alias="projectId"),
    revision_id: int | None = Query(default=None, alias="revisionId"),
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    return health.bind_rows(conn, system_or_404(conn, system_id), project_id, revision_id)


@router.put("/{system_id}/health-query", response_model=HealthQueryOut)
def put_health_query(
    system_id: int,
    body: HealthQueryPut,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return health.put_query(conn, system_or_404(conn, system_id), body, user)


@router.get("/{system_id}/sync-query", response_model=SyncQueryOut)
def get_sync_query(
    system_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    return sync_query.get_query(conn, system_id, user.team_code)


@router.put("/{system_id}/sync-query", response_model=SyncQueryOut)
def put_sync_query(
    system_id: int,
    body: SyncQueryPut,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return sync_query.put_query(conn, system_or_404(conn, system_id), body, user)


@router.get("/{system_id}/sync-query/binds", response_model=SyncBindsOut)
def get_sync_binds(
    system_id: int,
    project_id: int | None = Query(default=None, alias="projectId"),
    revision_id: int | None = Query(default=None, alias="revisionId"),
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    return sync_query.bind_rows(conn, system_or_404(conn, system_id), project_id, revision_id)


@router.post("/{system_id}/sync-query/test", response_model=SyncTestOut)
def test_sync_query(
    system_id: int,
    body: SyncTestIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    return sync_query.test_run(conn, system_or_404(conn, system_id), body)


@router.delete("/{system_id}", status_code=204)
def delete_system(system_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    system_or_404(conn, system_id)
    if registrations.system_has_registrations(conn, system_id):
        raise ApiError(409, "RULE_VIOLATION", "등록 건이 있는 System은 삭제할 수 없습니다")
    predecessors_service.check_delete(conn, system_id)  # also drops its own predecessor list
    health_query_id = health_repo.check_query(conn, system_id).query_id
    sync_query_repo.delete_for_system(conn, system_id)
    repo.delete(conn, system_id)
    if health_query_id is not None:
        admin_queries.delete(conn, health_query_id)
    return Response(status_code=204)
