"""/internal/jobs/*: batch jobs Airflow calls with the shared bearer token (ADR-0004).

Locally scripts/run-job.sh stands in for Airflow. Jobs of later stages are added with them.
"""

import hmac

import oracledb
from fastapi import APIRouter, Depends, Header, Request

from app.api.errors import ApiError
from app.db import get_conn
from app.models.base import CamelModel
from app.models.health import CheckJobOut, PurgeOut
from app.models.sync import SyncRetryOut
from app.services import alarms, health, registrations, sync_retry


def require_token(request: Request, authorization: str | None = Header(default=None)) -> None:
    token = request.app.state.settings.internal_api_token
    # Bytes, not str: compare_digest raises on a non-ASCII str (a header may carry any byte).
    given = (authorization or "").encode("utf-8", "surrogateescape")
    # No token set = every call refused, or "Bearer " alone would pass.
    if not token or not hmac.compare_digest(given, f"Bearer {token}".encode()):
        raise ApiError(401, "UNAUTHENTICATED", "내부 API 토큰이 필요합니다")


router = APIRouter(prefix="/internal/jobs", dependencies=[Depends(require_token)])


class AlarmJobOut(CamelModel):
    sent: int


class RecomputeJobOut(CamelModel):
    changed: int


@router.post("/recompute-status", response_model=RecomputeJobOut)
def recompute_status(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return RecomputeJobOut(changed=registrations.recompute_daily(conn))


@router.post("/milestone-alarm", response_model=AlarmJobOut)
def milestone_alarm(
    request: Request, conn: oracledb.Connection = Depends(get_conn, scope="function")
):
    return AlarmJobOut(sent=alarms.run(conn, request.app.state.settings.mail_link_base))


@router.post("/health-check", response_model=CheckJobOut)
def health_check(request: Request, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return CheckJobOut(checked=health.run_all(conn, request.app.state.settings.mail_link_base))


@router.post("/sync-retry", response_model=SyncRetryOut)
def sync_retry_job(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return sync_retry.run(conn)


@router.post("/purge-history", response_model=PurgeOut)
def purge_history(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return health.purge(conn)
