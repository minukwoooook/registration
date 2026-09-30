from fastapi import FastAPI

from app.api import admin, erp, lookups, me, projects, revisions, users
from app.api.errors import install_error_handlers
from app.config import Settings
from app.db import lifespan
from app.logging_config import configure_logging


def create_app(settings: Settings | None = None) -> FastAPI:
    configure_logging()
    app = FastAPI(title="Project-System Registration", lifespan=lifespan(settings or Settings()))
    install_error_handlers(app)
    for router in (
        me.router,
        lookups.router,
        users.router,
        erp.router,
        projects.router,
        revisions.router,
        admin.router,
    ):
        app.include_router(router, prefix="/api/v1")

    @app.get("/healthz", include_in_schema=False)
    def healthz():
        return {"status": "ok"}

    return app
