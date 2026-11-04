"""/admin/systems/{id}/alarm-rules: Milestone Alarm Rules (S8 기본 적용 · 알람 탭)."""

import oracledb
from fastapi import APIRouter, Depends, Response

from app.api.systems import system_or_404
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.defaults import AlarmRuleIn, AlarmRuleOut, AlarmRulePatch
from app.services import alarms as service

router = APIRouter(prefix="/systems/{system_id}/alarm-rules")


@router.get("", response_model=list[AlarmRuleOut])
def list_rules(
    system_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    return service.list_rules(conn, system_id, user.team_code)


@router.post("", response_model=AlarmRuleOut, status_code=201)
def create_rule(
    system_id: int,
    body: AlarmRuleIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    return service.create(conn, system_id, body, user)


@router.patch("/{rule_id}", response_model=AlarmRuleOut)
def update_rule(
    system_id: int,
    rule_id: int,
    body: AlarmRulePatch,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    system_or_404(conn, system_id)
    return service.update(conn, system_id, rule_id, body, user)


@router.delete("/{rule_id}", status_code=204)
def delete_rule(
    system_id: int, rule_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")
):
    system_or_404(conn, system_id)
    service.delete(conn, system_id, rule_id)
    return Response(status_code=204)
