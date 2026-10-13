"""/erp/projects: ERP search, auto-fill, Revision candidates (read-only)."""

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
def search(q: str = "", conn: oracledb.Connection = Depends(get_conn)):
    items, total = erp.search(conn, q.strip())
    return ErpSearchOut(items=items, total=total)


@router.get("/{code}", response_model=ErpProjectOut)
def get_one(code: str, conn: oracledb.Connection = Depends(get_conn)):
    found = erp.get(conn, code)
    if found is None:
        raise ApiError(404, "NOT_FOUND", "전사 Project가 없습니다")
    return found


@router.get("/{code}/revisions", response_model=list[RevisionCandidate])
def revision_candidates(code: str, conn: oracledb.Connection = Depends(get_conn)):
    return hub.revision_candidates(conn, code)
