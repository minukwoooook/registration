"""The only code that reads X-User-Id (ADR-0002).

The portal's user-ID handoff is still an open question; when it is settled, only this module
changes.
"""

import oracledb
from fastapi import Depends, Header

from app.api.errors import ApiError
from app.db import get_conn
from app.models.base import CamelModel


class CurrentUser(CamelModel):
    user_id: str
    name: str
    team_code: str
    team_name: str
    is_admin: bool


_SQL = """
SELECT u.USER_ID, u.USER_NAME, u.TEAM_CODE, u.TEAM_NAME,
       CASE WHEN EXISTS (SELECT 1 FROM R_CODE c
                          WHERE c.CODE_GROUP = 'ADMIN_TEAM' AND c.CODE = u.TEAM_CODE
                            AND c.USE_YN = 'Y')
            THEN 1 ELSE 0 END
  FROM R_V_HR_USER u
 WHERE u.USER_ID = :user_id
"""


def current_user(
    x_user_id: str | None = Header(default=None),
    conn: oracledb.Connection = Depends(get_conn),
) -> CurrentUser:
    if x_user_id:
        with conn.cursor() as cur:
            cur.execute(_SQL, user_id=x_user_id)
            row = cur.fetchone()
        if row:
            return CurrentUser(
                user_id=row[0],
                name=row[1],
                team_code=row[2],
                team_name=row[3],
                is_admin=bool(row[4]),
            )
    raise ApiError(401, "UNAUTHENTICATED", "사용자 정보를 확인할 수 없습니다")


def require_admin(user: CurrentUser = Depends(current_user)) -> CurrentUser:
    if not user.is_admin:
        raise ApiError(403, "FORBIDDEN", "ADMIN 권한이 필요합니다")
    return user
