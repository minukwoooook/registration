"""The only code that reads X-User-Id (ADR-0002).

The portal's user-ID handoff is still an open question; when it is settled, only this module
changes.
"""

import oracledb
from fastapi import Depends, Header, Request

from app.api.errors import ApiError
from app.db import get_conn, unit_of_work
from app.logging_config import set_user
from app.models.base import CamelModel


class CurrentUser(CamelModel):
    user_id: str
    name: str
    team_code: str
    team_name: str
    is_admin: bool


_SQL = """
SELECT u.USER_ID, u.USER_NAME, u.TEAM_CODE, u.TEAM_NAME,
       CASE WHEN EXISTS (SELECT 1 FROM R_V_ADMIN a WHERE a.USER_ID = u.USER_ID)
            THEN 1 ELSE 0 END
  FROM R_V_HR_USER u
 WHERE u.USER_ID = :user_id
"""


def current_user(
    x_user_id: str | None = Header(default=None),
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
) -> CurrentUser:
    return _resolve(conn, x_user_id)


def current_user_released(
    request: Request, x_user_id: str | None = Header(default=None)
) -> CurrentUser:
    """current_user on a connection that goes back to the pool at once, for routes that then
    wait on an outside system and open their own short unit of work (option APIs, ADR-0042)."""
    with unit_of_work(request.app.state.pool) as conn:
        return _resolve(conn, x_user_id)


def _resolve(conn: oracledb.Connection, x_user_id: str | None) -> CurrentUser:
    if x_user_id:
        set_user(x_user_id)  # the request log line shows who called, even when refused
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
    raise ApiError(401, "UNAUTHENTICATED", "We couldn't identify you")


def require_admin(user: CurrentUser = Depends(current_user)) -> CurrentUser:
    if not user.is_admin:
        raise ApiError(403, "FORBIDDEN", "ADMIN access required")
    return user


def require_admin_released(user: CurrentUser = Depends(current_user_released)) -> CurrentUser:
    return require_admin(user)
