"""/admin/systems/{id}/predecessors, /dependents and /admin/graph (spec.md → 선후행 관계)."""

import oracledb
from fastapi import APIRouter, Depends

from app.api.systems import system_or_404
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.predecessors import DependentsOut, GraphOut, PredecessorsOut, PredecessorsPut
from app.services import predecessors as service

router = APIRouter()


@router.get("/systems/{system_id}/predecessors", response_model=PredecessorsOut)
def get_predecessors(
    system_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")
):
    system_or_404(conn, system_id)
    return service.get(conn, system_id)


@router.put("/systems/{system_id}/predecessors", response_model=PredecessorsOut)
def put_predecessors(
    system_id: int,
    body: PredecessorsPut,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    return service.put(conn, system_id, body.system_ids, user.user_id)


@router.get("/systems/{system_id}/dependents", response_model=DependentsOut)
def get_dependents(system_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    system_or_404(conn, system_id)
    return service.dependents(conn, system_id)


@router.get("/graph", response_model=GraphOut)
def get_graph(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return service.graph(conn)
