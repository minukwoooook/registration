"""Job runner: a long job requested from a screen runs in the background on its own connection,
and its progress lives in JOB_RUN so any worker can answer GET /jobs/{id} (D6).

Unlike a request, a job commits as it goes: after the total is known and after every step, so
the progress (and the work of each step) is visible while it runs.
"""

import logging
from collections.abc import Callable

import oracledb

from app.api.errors import ApiError
from app.db import commit, unit_of_work
from app.models.health import JobOut
from app.repositories import job_runner as repo

log = logging.getLogger(__name__)

# work(conn, started(total), checked()) does the job on the job's connection.
Work = Callable[[oracledb.Connection, Callable[[int], None], Callable[[], None]], object]


def start(conn, job_type: str, user_id: str) -> tuple[int, bool]:
    """(job id, whether it is new). A RUNNING job of the type is joined instead; one running
    longer than 30 minutes is taken as cut off and failed first."""
    repo.lock(conn)
    repo.fail_stale(conn, job_type)
    found = repo.running(conn, job_type)
    if found is not None:
        return found, False
    return repo.insert(conn, job_type, user_id), True


def execute(pool: oracledb.ConnectionPool, job_id: int, work: Work) -> None:
    """Each commit also runs the after-commit work registered so far (app.db.commit); a failure
    rolls back and drops the rest, and is recorded on a fresh connection (the job's may be closed,
    e.g. by a query timeout)."""
    try:
        with unit_of_work(pool) as conn:

            def started(total: int) -> None:
                repo.set_total(conn, job_id, total)
                commit(conn)

            def checked() -> None:
                repo.step(conn, job_id)
                commit(conn)

            work(conn, started, checked)
            repo.finish(conn, job_id)
    except Exception as e:
        log.exception("job %s failed", job_id)
        with unit_of_work(pool) as conn:
            repo.finish(conn, job_id, str(e) or type(e).__name__)


def get(conn, job_id: int) -> JobOut:
    found = repo.get(conn, job_id)
    if found is None:
        raise ApiError(404, "NOT_FOUND", "Job not found")
    return found
