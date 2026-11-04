"""Every route commits before the response: get_conn is always scope="function" (ADR-0034)."""

from fastapi.routing import APIRoute

from app.config import Settings
from app.db import get_conn
from app.main import create_app


def _api_routes(routes):
    for route in routes:
        if isinstance(route, APIRoute):
            yield route
        elif hasattr(route, "original_router"):  # an included router (FastAPI 0.141)
            yield from _api_routes(route.original_router.routes)


def _conn_scopes(dependant, path: str):
    for dep in dependant.dependencies:
        if dep.call is get_conn:
            yield path, dep.scope
        yield from _conn_scopes(dep, path)


def test_every_route_takes_get_conn_with_function_scope():
    settings = Settings(
        db_dsn="unused",
        db_user="unused",
        db_password="unused",
        internal_api_token="unused",
        dev_clock_enabled=True,
        dev_plugins_enabled=True,
    )
    app = create_app(settings)
    found = [
        found
        for route in _api_routes(app.routes)
        for found in _conn_scopes(route.dependant, route.path)
    ]
    assert found  # the walk reaches the dependency
    assert [(path, scope) for path, scope in found if scope != "function"] == []
