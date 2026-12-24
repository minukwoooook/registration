"""/admin/*: every route here requires ADMIN (403 FORBIDDEN otherwise)."""

from fastapi import APIRouter, Depends

from app.api import (
    action_plugins,
    admin_queries,
    alarms,
    aliases,
    codes,
    defaults,
    ext_clients,
    pivot_sql,
    predecessors,
    project_attr_defs,
    subcat_types,
    sync,
    systems,
    versioning,
)
from app.auth.adapter import require_admin

router = APIRouter(prefix="/admin", dependencies=[Depends(require_admin)])
for sub in (
    action_plugins,
    admin_queries,
    subcat_types,
    project_attr_defs,
    codes,
    systems,
    sync,
    versioning,
    predecessors,
    defaults,
    alarms,
    aliases,
    pivot_sql,
    ext_clients,
):
    router.include_router(sub.router)
