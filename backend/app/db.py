"""python-oracledb thin sync pool and the transaction boundary (ADR-0034).

One request = one connection = one transaction: `get_conn` (always `scope="function"`) commits when
the endpoint returns, before the response, and rolls back on any exception. Code below the API
layer never commits on its own, so work that must happen "in the same transaction" (Link sync,
status, history) simply shares this connection. Work that must wait for the commit is registered
with `after_commit(conn, fn)`.
"""

import logging
from collections.abc import Callable, Iterator
from contextlib import asynccontextmanager, contextmanager

import oracledb
from fastapi import FastAPI, Request

from app.config import Settings

log = logging.getLogger(__name__)

# CLOB columns (e.g. ADMIN_QUERY.SQL_TEXT) come back as str.
oracledb.defaults.fetch_lobs = False

# Work waiting for the commit, per connection inside a unit_of_work (keyed by id(conn)).
_after: dict[int, list[Callable[[], None]]] = {}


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


@contextmanager
def unit_of_work(pool: oracledb.ConnectionPool) -> Iterator[oracledb.Connection]:
    """One connection, one transaction: commit (then the after-commit work) on a normal exit,
    roll back and drop that work on an exception."""
    conn = pool.acquire()
    _after[id(conn)] = []
    try:
        yield conn
        commit(conn)
    except BaseException:
        _after[id(conn)] = []
        # A closed connection (e.g. after a query timeout) cannot roll back; the server already
        # did, and trying would replace the real error with "not connected".
        if conn.is_healthy():
            conn.rollback()
        raise
    finally:
        del _after[id(conn)]
        pool.release(conn)


def commit(conn: oracledb.Connection) -> None:
    """Commits, then runs the work registered so far in order. A job that commits as it goes calls
    this for each commit. A failing task is logged and the rest still run: the data is committed."""
    conn.commit()
    tasks, _after[id(conn)] = _after[id(conn)], []
    for fn in tasks:
        try:
            fn()
        except Exception:
            log.exception("after-commit task failed")


def after_commit(conn: oracledb.Connection, fn: Callable[[], None]) -> None:
    """Runs fn() once this connection's transaction commits; dropped if it rolls back."""
    if id(conn) not in _after:
        raise RuntimeError("after_commit needs a connection from unit_of_work")
    _after[id(conn)].append(fn)


def get_conn(request: Request) -> Iterator[oracledb.Connection]:
    with unit_of_work(request.app.state.pool) as conn:
        yield conn
