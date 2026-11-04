"""/admin/subcat-types."""

import oracledb
from fastapi import APIRouter, Depends, Response

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.engine.query_executor import QueryPurpose
from app.models.admin import SubcatTypeIn, SubcatTypeOut, SubcatTypePatch
from app.repositories import admin_queries, versioning
from app.repositories import subcat_types as repo

router = APIRouter(prefix="/subcat-types")

USER_DEFINED = "USER_DEFINED"  # provided by V006; the only type without a list query


def _get_or_404(conn: oracledb.Connection, type_id: int) -> SubcatTypeOut:
    t = repo.get(conn, type_id)
    if t is None:
        raise ApiError(404, "NOT_FOUND", "Sub Category 타입이 없습니다")
    return t


def _check_list_query(conn: oracledb.Connection, query_id: int | None) -> None:
    """Every type but User Defined is listed, so it needs a SUBCAT_LIST query (ADR-0020)."""
    q = admin_queries.get(conn, query_id) if query_id is not None else None
    reason = None
    if query_id is None:
        reason = "REQUIRED"
    elif q is None:
        reason = "NOT_FOUND"
    elif q.purpose != QueryPurpose.SUBCAT_LIST:
        reason = "WRONG_PURPOSE"
    if reason:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "목록 쿼리를 확인하세요",
            [{"field": "listQueryId", "reason": reason}],
        )


def _check_name_free(conn: oracledb.Connection, name: str, *, except_id: int | None = None) -> None:
    """S8 shows types by name only, so names are unique like codes (spec.md → 기준 정보)."""
    if repo.name_taken(conn, name, except_id=except_id):
        raise ApiError(409, "RULE_VIOLATION", "이미 있는 타입 이름입니다")


@router.get("", response_model=list[SubcatTypeOut])
def list_types(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return repo.list_all(conn)


@router.post("", response_model=SubcatTypeOut, status_code=201)
def create_type(
    body: SubcatTypeIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    _check_list_query(conn, body.list_query_id)
    _check_name_free(conn, body.type_name)
    try:
        new_id = repo.insert(
            conn,
            type_code=body.type_code,
            type_name=body.type_name,
            list_query_id=body.list_query_id,
            need_revision=body.need_revision,
            use=body.use,
            user_id=user.user_id,
        )
    except oracledb.IntegrityError:
        raise ApiError(409, "RULE_VIOLATION", "이미 있는 타입 코드입니다") from None
    return _get_or_404(conn, new_id)


@router.patch("/{type_id}", response_model=SubcatTypeOut)
def update_type(
    type_id: int,
    body: SubcatTypePatch,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    t = _get_or_404(conn, type_id)
    changes = body.model_dump(exclude_unset=True)
    if t.type_code == USER_DEFINED and changes.keys() - {"type_name"}:
        raise ApiError(409, "RULE_VIOLATION", "User Defined는 이름만 바꿀 수 있습니다")
    if "list_query_id" in changes:
        _check_list_query(conn, body.list_query_id)
    if changes.get("type_name") is not None:
        _check_name_free(conn, body.type_name, except_id=type_id)
    for field in ("type_name", "need_revision", "use"):
        if changes.get(field) is not None:
            setattr(t, field, changes[field])
    if "list_query_id" in changes:
        t.list_query_id = body.list_query_id
    repo.update(conn, t, user.user_id)
    return _get_or_404(conn, type_id)


@router.delete("/{type_id}", status_code=204)
def delete_type(type_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    t = repo.get(conn, type_id)
    if t is not None and t.type_code == USER_DEFINED:
        raise ApiError(409, "RULE_VIOLATION", "User Defined는 삭제할 수 없습니다")
    if versioning.subcat_in_use(conn, type_id):
        raise ApiError(409, "RULE_VIOLATION", "System Section에서 쓰는 타입은 삭제할 수 없습니다")
    if not repo.delete(conn, type_id):
        raise ApiError(404, "NOT_FOUND", "Sub Category 타입이 없습니다")
    return Response(status_code=204)
