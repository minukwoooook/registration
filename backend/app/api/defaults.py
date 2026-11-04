"""/admin/…: Default Systems per System and per Product Type, "apply to ongoing Projects", and
the Milestone codes of a Product Type (S8 기본 적용 · 알람 탭, S10)."""

import oracledb
from fastapi import APIRouter, Depends

from app.api.systems import system_or_404
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.defaults import (
    ApplyExistingIn,
    ApplyOut,
    ApplyPreviewOut,
    DefaultPtypesOut,
    DefaultPtypesPut,
    DefaultRow,
    DefaultsPut,
    SystemDefaultPtypes,
)
from app.repositories import erp
from app.services import defaults as service

router = APIRouter()


@router.get("/systems/{system_id}/default-ptypes", response_model=DefaultPtypesOut)
def get_system_ptypes(
    system_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")
):
    system_or_404(conn, system_id)
    return service.system_ptypes(conn, system_id)


@router.put("/systems/{system_id}/default-ptypes", response_model=DefaultPtypesOut)
def put_system_ptypes(
    system_id: int,
    body: DefaultPtypesPut,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    return service.put_system_ptypes(conn, system_id, body.product_types, user.user_id)


@router.get("/default-ptypes", response_model=list[SystemDefaultPtypes])
def get_all_ptypes(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return service.all_ptypes(conn)


@router.get("/product-types/{code}/defaults", response_model=list[DefaultRow])
def get_defaults(code: str, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return service.rows(conn, code)


@router.put("/product-types/{code}/defaults", response_model=list[DefaultRow])
def put_defaults(
    code: str,
    body: DefaultsPut,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return service.put_rows(conn, code, body.system_ids, user.user_id)


@router.post("/product-types/{code}/apply-existing/preview", response_model=ApplyPreviewOut)
def apply_preview(
    code: str,
    body: ApplyExistingIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return ApplyPreviewOut(items=service.apply_preview(conn, code, body.system_ids, user))


@router.post("/product-types/{code}/apply-existing", response_model=ApplyOut)
def apply(
    code: str,
    body: ApplyExistingIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return ApplyOut(created=service.apply(conn, code, body.system_ids, user))


@router.get("/product-types/{code}/milestones", response_model=list[str])
def milestones(code: str, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    service.product_type_or_404(conn, code)
    return erp.milestone_codes(conn, code)
