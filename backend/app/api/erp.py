"""/erp/projects: ERP search (one item per ERP row), Revision candidates (read-only)."""

import oracledb
from fastapi import APIRouter, Depends

from app.api.errors import ApiError
from app.auth.adapter import current_user
from app.db import get_conn
from app.models.projects import ErpProjectOut, ErpSearchOut, RevisionCandidate
from app.repositories import erp
from app.services import hub

router = APIRouter(prefix="/erp/projects", dependencies=[Depends(current_user)])


@router.get("", response_model=ErpSearchOut)
def search(q: str = "", conn: oracledb.Connection = Depends(get_conn, scope="function")):
    items, total = erp.search(conn, q.strip())
    return ErpSearchOut(items=items, total=total)


@router.get("/by-plm-code/{plm_code}", response_model=ErpProjectOut)
def by_plm_code(plm_code: str, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    row = erp.get_by_plm(conn, plm_code)
    if row is None:
        raise ApiError(404, "NOT_FOUND", "PLM Project not found")
    return row


@router.get("/{code}/revisions", response_model=list[RevisionCandidate])
def revision_candidates(
    code: str,
    projectId: int | None = None,  # noqa: N803 (query parameter name)
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
):
    return hub.revision_candidates(conn, code, projectId)
