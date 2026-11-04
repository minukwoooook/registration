"""POST /registration-plans (S4 등록 계획)."""

import oracledb
from fastapi import APIRouter, Depends

from app.db import get_conn
from app.models.registration_plans import PlanIn, PlanOut
from app.services import registration_plans as service

router = APIRouter()


@router.post("/registration-plans", response_model=PlanOut)
def create_plan(body: PlanIn, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return service.plan(conn, body)
