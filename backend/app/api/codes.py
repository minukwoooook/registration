"""/admin/codes. Groups with SYSTEM_YN='Y' codes are changed only by migrations."""

import oracledb
from fastapi import APIRouter, Depends

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.admin import CodeGroupOut, CodeGroupPut
from app.repositories import codes as repo

router = APIRouter(prefix="/codes")


@router.get("", response_model=list[CodeGroupOut])
def list_codes(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return repo.list_groups(conn)


@router.put("/{group}", response_model=CodeGroupOut)
def replace_group(
    group: str,
    body: CodeGroupPut,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    if repo.is_system_group(conn, group):
        raise ApiError(409, "RULE_VIOLATION", "시스템 코드는 화면에서 바꿀 수 없습니다")
    codes = [c.code for c in body.codes]
    if len(codes) != len(set(codes)):
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "코드가 중복되었습니다",
            [{"field": "codes", "reason": "DUPLICATE"}],
        )
    repo.replace_group(conn, group, body.codes, user.user_id)
    found = [g for g in repo.list_groups(conn) if g.group == group]
    return found[0] if found else CodeGroupOut(group=group, system_yn=False, codes=[])
