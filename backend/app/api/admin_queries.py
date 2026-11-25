"""/admin/queries: ADMIN Query CRUD and test run (ADR-0005)."""

import oracledb
from fastapi import APIRouter, Depends, Response

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.engine import query_executor
from app.engine.health import judge
from app.engine.project_rules import normalize_revision
from app.engine.query_executor import QueryPurpose
from app.models.admin import (
    AdminQueryOut,
    HealthJudged,
    QueryIn,
    QueryPatch,
    QueryRef,
    QueryTestIn,
    QueryTestOut,
)
from app.repositories import admin_queries as repo
from app.repositories import systems, versioning
from app.services import health
from app.services import versioning as versioning_service

router = APIRouter(prefix="/queries")


def _input_refs(conn: oracledb.Connection, query_id: int) -> list[QueryRef]:
    refs = []
    for u in versioning.query_uses(conn, query_id):
        version = "Draft" if u.state == "DRAFT" else f"v{u.version_no}"
        refs.append(
            QueryRef(
                kind="INPUT", id=u.version_id, name=f"{u.system_code} {version} · {u.input_key}"
            )
        )
    return refs


def _get_or_404(conn: oracledb.Connection, query_id: int) -> AdminQueryOut:
    q = repo.get(conn, query_id)
    if q is None:
        raise ApiError(404, "NOT_FOUND", "쿼리가 없습니다")
    q.references = repo.references(conn, query_id) + _input_refs(conn, query_id)
    return q


@router.get("", response_model=list[AdminQueryOut])
def list_queries(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return repo.list_all(conn)


@router.post("", response_model=AdminQueryOut, status_code=201)
def create_query(
    body: QueryIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    query_executor.validate(body.sql_text, body.purpose)
    new_id = repo.insert(conn, body.purpose, body.sql_text, user.user_id)
    return _get_or_404(conn, new_id)


@router.post("/test", response_model=QueryTestOut)
def test_query(
    body: QueryTestIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    binds = {**body.binds, "user_id": user.user_id}
    p, r = health.sample(conn, body.sample_project_id, body.sample_revision_id)
    if p:
        binds["project_code"] = p.code
    if r:
        binds["revision"] = r.name
    elif body.sample_revision_name and body.sample_revision_name.strip():
        binds["revision"] = normalize_revision(body.sample_revision_name)
    if body.purpose == QueryPurpose.HEALTH:
        if body.system_id is None:
            raise ApiError(
                400,
                "VALIDATION_FAILED",
                "상태 체크 쿼리 테스트에는 System이 필요합니다",
                [{"field": "systemId", "reason": "REQUIRED"}],
            )
        system = systems.get(conn, body.system_id)
        if system is None:
            raise ApiError(404, "NOT_FOUND", "System이 없습니다")
        health.check_sql(conn, system, body.sql_text)
    result = query_executor.execute(conn, body.sql_text, body.purpose, binds)
    out = QueryTestOut(columns=result.columns, rows=result.rows, truncated=result.truncated)
    if body.purpose == QueryPurpose.HEALTH:
        status, message = judge(result.columns, result.rows)
        out.health = HealthJudged(status=status, message=message)
    return out


@router.get("/{query_id}", response_model=AdminQueryOut)
def get_query(query_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return _get_or_404(conn, query_id)


@router.patch("/{query_id}", response_model=AdminQueryOut)
def update_query(
    query_id: int,
    body: QueryPatch,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    q = _get_or_404(conn, query_id)
    query_executor.validate(body.sql_text, q.purpose)
    # Shared by every version that uses it: it must still fit each of them (ADR-0008).
    versioning_service.check_query_edit(conn, query_id, q.purpose, body.sql_text)
    repo.update_sql(conn, query_id, body.sql_text, user.user_id)
    return _get_or_404(conn, query_id)


@router.delete("/{query_id}", status_code=204)
def delete_query(query_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    q = _get_or_404(conn, query_id)
    if q.references:
        raise ApiError(409, "RULE_VIOLATION", "사용 중인 쿼리는 삭제할 수 없습니다")
    repo.delete(conn, query_id)
    return Response(status_code=204)
