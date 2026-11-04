"""GET /jobs/{jobId}: progress of a job requested from a screen (D6)."""

import oracledb
from fastapi import APIRouter, Depends

from app.db import get_conn
from app.models.health import JobOut
from app.services import job_runner as service

router = APIRouter()


@router.get("/jobs/{job_id}", response_model=JobOut)
def get_job(job_id: int, conn: oracledb.Connection = Depends(get_conn, scope="function")):
    return service.get(conn, job_id)
