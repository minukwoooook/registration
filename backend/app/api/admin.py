"""/admin/*: every route here requires ADMIN (403 FORBIDDEN otherwise)."""

from fastapi import APIRouter, Depends

from app.api import admin_queries, codes, project_attr_defs, subcat_types
from app.auth.adapter import require_admin

router = APIRouter(prefix="/admin", dependencies=[Depends(require_admin)])
router.include_router(admin_queries.router)
router.include_router(subcat_types.router)
router.include_router(project_attr_defs.router)
router.include_router(codes.router)
