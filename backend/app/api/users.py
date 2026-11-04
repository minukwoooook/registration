"""GET /users?q=: user search for pickers (System owners, …)."""

import oracledb
from fastapi import APIRouter, Depends

from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.systems import UserOut
from app.repositories import users

router = APIRouter()


@router.get("/users", response_model=list[UserOut])
def search_users(
    q: str = "",
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    _: CurrentUser = Depends(current_user),
):
    return users.search(conn, q.strip()) if q.strip() else []
