"""/internal/jobs/*: batch jobs Airflow calls with the shared bearer token (ADR-0004).

Locally scripts/run-job.sh stands in for Airflow. Jobs of later stages are added with them.
"""

import hmac
import json
import logging
import time
from collections.abc import Callable
from typing import TypeVar

import oracledb
from fastapi import APIRouter, Depends, Header, Request

from app.api.errors import ApiError
from app.db import get_conn
from app.models.base import CamelModel
from app.models.health import CheckJobOut, PurgeOut
from app.models.sync import SyncRetryOut
from app.services import alarms, health, project_close, registrations, sync_retry

log = logging.getLogger(__name__)
Out = TypeVar("Out", bound=CamelModel)


def require_token(request: Request, authorization: str | None = Header(default=None)) -> None:
    token = request.app.state.settings.internal_api_token
    # Bytes, not str: compare_digest raises on a non-ASCII str (a header may carry any byte).
    given = (authorization or "").encode("utf-8", "surrogateescape")
    # No token set = every call refused, or "Bearer " alone would pass.
    if not token or not hmac.compare_digest(given, f"Bearer {token}".encode()):
        raise ApiError(401, "UNAUTHENTICATED", "내부 API 토큰이 필요합니다")


router = APIRouter(prefix="/internal/jobs", dependencies=[Depends(require_token)])


def _logged(job: str, work: Callable[[], Out]) -> Out:
    """Log the job's start, then its duration and counts or its failure: the server side of a
    run Airflow sees only as a status (after a 504 at 330 s the job still finishes here).
    "finished" is logged before the commit; a failing commit shows as a 500 traceback."""
    log.info("job %s started", job)
    start = time.monotonic()
    try:
        out = work()
    except Exception:
        log.exception("job %s failed after %.1fs", job, time.monotonic() - start)
        raise
    counts = json.dumps(out.model_dump(by_alias=True))
    log.info("job %s finished in %.1fs: %s", job, time.monotonic() - start, counts)
    return out


class AlarmJobOut(CamelModel):
    sent: int


class RecomputeJobOut(CamelModel):
    changed: int


@router.post("/recompute-status", response_model=RecomputeJobOut)
def recompute_status(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return _logged(
        "recompute-status", lambda: RecomputeJobOut(changed=registrations.recompute_daily(conn))
    )


class CloseProjectsJobOut(CamelModel):
    closed: int


@router.post("/close-projects", response_model=CloseProjectsJobOut)
def close_projects(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return _logged(
        "close-projects",
        lambda: CloseProjectsJobOut(closed=project_close.close_projects(conn)),
    )


@router.post("/milestone-alarm", response_model=AlarmJobOut)
def milestone_alarm(
    request: Request, conn: oracledb.Connection = Depends(get_conn, scope="function")
):
    link_base = request.app.state.settings.mail_link_base
    return _logged("milestone-alarm", lambda: AlarmJobOut(sent=alarms.run(conn, link_base)))


@router.post("/health-check", response_model=CheckJobOut)
def health_check(request: Request, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    link_base = request.app.state.settings.mail_link_base
    return _logged("health-check", lambda: CheckJobOut(checked=health.run_all(conn, link_base)))


@router.post("/sync-retry", response_model=SyncRetryOut)
def sync_retry_job(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return _logged("sync-retry", lambda: sync_retry.run(conn))


@router.post("/purge-history", response_model=PurgeOut)
def purge_history(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return _logged("purge-history", lambda: health.purge(conn))
