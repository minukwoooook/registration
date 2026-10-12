"""python-oracledb thin sync pool and the per-request transaction.

One request = one connection = one transaction: `get_conn` commits when the endpoint returns and
rolls back on any exception. Code below the API layer never commits on its own, so work that must
happen "in the same transaction" (Link sync, status, history) simply shares this connection.
"""

from collections.abc import Iterator
from contextlib import asynccontextmanager

import oracledb
from fastapi import FastAPI, Request

from app.config import Settings

# CLOB columns (e.g. ADMIN_QUERY.SQL_TEXT) come back as str.
oracledb.defaults.fetch_lobs = False


def create_pool(settings: Settings) -> oracledb.ConnectionPool:
    return oracledb.create_pool(
        user=settings.db_user,
        password=settings.db_password,
        dsn=settings.db_dsn,
        min=settings.db_pool_min,
        max=settings.db_pool_max,
        increment=1,
    )


def lifespan(settings: Settings):
    @asynccontextmanager
    async def _lifespan(app: FastAPI):
        app.state.settings = settings
        app.state.pool = create_pool(settings)
        yield
        app.state.pool.close(force=True)

    return _lifespan


def get_conn(request: Request) -> Iterator[oracledb.Connection]:
    pool: oracledb.ConnectionPool = request.app.state.pool
    conn = pool.acquire()
    try:
        yield conn
        conn.commit()
    except BaseException:
        # A closed connection (e.g. after a query timeout) cannot roll back; the server already
        # did, and trying would replace the real error with "not connected".
        if conn.is_healthy():
            conn.rollback()
        raise
    finally:
        pool.release(conn)
