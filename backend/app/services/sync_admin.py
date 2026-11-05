"""Sync actions of S8 (spec.md → Sync Query → System 멈춤, 실행과 재시도): resume a stopped
System, rerun a failed Registration."""

from app.api.errors import ApiError
from app.db import after_commit
from app.repositories import registrations as reg_repo
from app.repositories import sync_request
from app.repositories import sync_run as repo
from app.services import sync_worker


def resume(conn, system_id: int, user_id: str) -> None:
    """The definition stays; what is left waiting goes with the next `sync-retry`."""
    if not repo.resume_system(conn, system_id, user_id):
        raise ApiError(409, "RULE_VIOLATION", "Sync가 멈춘 System이 아닙니다")


def retry(conn, reg_id: int, user_id: str) -> None:
    if reg_repo.get(conn, reg_id) is None:
        raise ApiError(404, "NOT_FOUND", "Registration이 없습니다")
    reg = reg_repo.lock(conn, reg_id)  # as a recompute does, so the status cannot change under it
    flags = sync_request.flags(conn, reg.system_id)
    if not flags.use:
        raise ApiError(409, "RULE_VIOLATION", "Sync를 쓰지 않는 System입니다")
    if flags.stopped:
        raise ApiError(409, "RULE_VIOLATION", "Sync가 멈춘 System입니다. 먼저 재개하세요")
    if reg.status != "IN_PROGRESS":
        raise ApiError(409, "RULE_VIOLATION", "등록 완료 상태가 아니어서 다시 실행할 수 없습니다")
    if not repo.retry_failed(conn, reg_id, user_id):
        raise ApiError(409, "RULE_VIOLATION", "실패한 Registration이 아닙니다")
    after_commit(conn, lambda: sync_worker.submit(reg_id))
