"""/admin/project-attr-defs."""

import oracledb
from fastapi import APIRouter, Depends, Response

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.admin import ProjectAttrDefIn, ProjectAttrDefOut, ProjectAttrDefPatch
from app.repositories import project_attr_defs as repo

router = APIRouter(prefix="/project-attr-defs")


def _get_or_404(conn: oracledb.Connection, attr_key: str) -> ProjectAttrDefOut:
    d = repo.get(conn, attr_key)
    if d is None:
        raise ApiError(404, "NOT_FOUND", "확장 속성이 없습니다")
    return d


@router.get("", response_model=list[ProjectAttrDefOut])
def list_defs(conn: oracledb.Connection = Depends(get_conn)):
    return repo.list_all(conn)


@router.post("", response_model=ProjectAttrDefOut, status_code=201)
def create_def(
    body: ProjectAttrDefIn,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    d = ProjectAttrDefOut(**body.model_dump())
    try:
        repo.insert(conn, d, user.user_id)
    except oracledb.IntegrityError:
        raise ApiError(409, "RULE_VIOLATION", "이미 있는 속성 키입니다") from None
    return d


@router.patch("/{attr_key}", response_model=ProjectAttrDefOut)
def update_def(
    attr_key: str,
    body: ProjectAttrDefPatch,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    d = _get_or_404(conn, attr_key)
    for field, value in body.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(d, field, value)
    repo.update(conn, d, user.user_id)
    return d


@router.delete("/{attr_key}", status_code=204)
def delete_def(attr_key: str, conn: oracledb.Connection = Depends(get_conn)):
    # Values in PROJECT_ATTR arrive in P3; the delete rule is completed there.
    if not repo.delete(conn, attr_key):
        raise ApiError(404, "NOT_FOUND", "확장 속성이 없습니다")
    return Response(status_code=204)
