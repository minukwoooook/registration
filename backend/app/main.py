import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from starlette.middleware.cors import CORSMiddleware
from starlette.types import ASGIApp, Receive, Scope, Send

from app import mail
from app.actions import registry as action_registry
from app.actions.dev_fake import DEV_PREFIX
from app.actions.jira_admin import make_plugin
from app.api import (
    admin,
    dev,
    erp,
    ext,
    health,
    job_runner,
    jobs,
    lookups,
    me,
    option_apis,
    overview,
    projects,
    registration_plans,
    registrations,
    revisions,
    runtime,
    system_view,
    users,
)
from app.api.errors import install_error_handlers
from app.api.ext_call_log import ExtCallLog
from app.api.request_log import RequestLog
from app.config import Settings
from app.db import lifespan
from app.logging_config import configure_logging
from app.option_apis import dev_fake as dev_option_apis
from app.option_apis import jira as jira_option_apis
from app.option_apis import registry as option_registry
from app.services import sync_runner


def _lifespan(settings: Settings):
    """The request pool (app.db), then the Sync worker with its own pool (sync_runner)."""
    base = lifespan(settings)

    @asynccontextmanager
    async def _run(app: FastAPI):
        async with base(app):
            started = None if settings.ext_only else sync_runner.start(settings)
            try:
                yield
            finally:
                sync_runner.stop(started)

    return _run


EXT_PATH = "/api/v1/ext/"
LOCALHOST_ORIGIN = r"https?://(localhost|127\.0\.0\.1)(:\d+)?"


class ExtCors:
    """CORS for /api/v1/ext/* only (ADR-0043); every other path passes through untouched."""

    def __init__(self, app: ASGIApp, origins: str) -> None:
        self.app = app
        self.cors = CORSMiddleware(
            app,
            allow_origins=[o.strip() for o in origins.split(",") if o.strip()],
            allow_origin_regex=LOCALHOST_ORIGIN,  # full match
            allow_methods=["GET"],
            allow_headers=["Authorization"],
        )

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        ext = scope["type"] == "http" and scope["path"].startswith(EXT_PATH)
        await (self.cors if ext else self.app)(scope, receive, send)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    configure_logging(settings.log_dir)
    mail.configure(settings.mail_link_base, mail.parse_domains(settings.mail_allowed_domains))
    # EXT_ONLY: no /docs, /redoc or /openapi.json either (ext-api-guide.md is the API's guide).
    no_docs = dict(docs_url=None, redoc_url=None, openapi_url=None) if settings.ext_only else {}
    app = FastAPI(title="Project-System Registration", lifespan=_lifespan(settings), **no_docs)
    install_error_handlers(app)
    app.add_middleware(ExtCallLog)  # inside CORS: preflights are not recorded
    app.add_middleware(ExtCors, origins=settings.cors_allowed_origins)
    app.add_middleware(RequestLog)  # added last = outermost: logs CORS preflights too

    @app.get("/healthz", include_in_schema=False)
    def healthz():
        return {"status": "ok"}

    if settings.ext_only:  # P9zzx: the external read API alone
        for router in (ext.router, ext.projects_router, ext.systems_router):
            app.include_router(router, prefix="/api/v1")
        return app
    if settings.dev_clock_enabled:  # local only (D7)
        app.include_router(dev.router)
    app.include_router(jobs.router)
    action_registry.clear()
    if settings.dev_plugins_enabled:  # local only
        action_registry.register(DEV_PREFIX)
    if settings.jira_base_url:
        action_registry.register(make_plugin(settings.jira_base_url, settings.jira_token))
    option_registry.clear()
    if settings.dev_plugins_enabled:  # local only: in-memory Jira connections
        dev_option_apis.register()
    if jira_conns := jira_option_apis.connections_from_env(os.environ):
        jira_option_apis.register(jira_conns)
    for router in (
        me.router,
        lookups.router,
        users.router,
        overview.router,
        erp.router,
        projects.router,
        revisions.router,
        registrations.router,
        registration_plans.router,
        runtime.router,
        system_view.router,
        health.router,
        job_runner.router,
        admin.router,
        option_apis.router,
        ext.router,
        ext.projects_router,
        ext.systems_router,
    ):
        app.include_router(router, prefix="/api/v1")

    return app
