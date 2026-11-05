"""Sync results for S8 and other systems (spec.md → Sync Query → Sync 상태; api.md →
GET /registrations/{id}/sync, sync-states, sync-runs, sync-query/history)."""

import base64
from datetime import datetime

from app.api.errors import ApiError
from app.engine.sync_rules import sync_state
from app.models.sync import (
    RegistrationSyncOut,
    SyncCounts,
    SyncHistEntry,
    SyncHistoryOut,
    SyncHistStatement,
    SyncLastRun,
    SyncRunEntry,
    SyncRunsOut,
    SyncStateEntry,
    SyncStatesOut,
)
from app.repositories import sync_request
from app.repositories import sync_results as repo
from app.services import registrations


def _bad_cursor() -> ApiError:
    return ApiError(
        400, "VALIDATION_FAILED", "잘못된 cursor입니다", [{"field": "cursor", "reason": "BAD"}]
    )


def _int_cursor(cursor: str | None) -> int | None:
    try:
        return int(cursor) if cursor else None
    except ValueError:
        raise _bad_cursor() from None


def registration_sync(conn, reg_id: int) -> RegistrationSyncOut:
    reg = registrations.reg_or_404(conn, reg_id)
    flags = sync_request.flags(conn, reg.system_id)
    found = repo.reg_sync(conn, reg_id)
    state = (
        sync_state(found.req_seq, found.done_seq, found.failed, found.last_status)
        if found
        else None
    )
    return RegistrationSyncOut(
        use=flags.use,
        system_stopped=flags.stopped,
        state=state,
        last_applied_at=found.last_applied_at if found else None,
        last_error=found.last_error if state == "FAILED" else None,
    )


def _encode(row: repo.StateRow) -> str:
    raw = f"{row.activity.isoformat()}|{row.reg_id}"
    return base64.urlsafe_b64encode(raw.encode()).decode().rstrip("=")


def _decode(cursor: str) -> tuple[datetime, int]:
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)).decode()
        at, reg_id = raw.split("|")
        return datetime.fromisoformat(at), int(reg_id)
    except ValueError:  # also bad base64 and bad UTF-8
        raise _bad_cursor() from None


def _state_entry(r: repo.StateRow) -> SyncStateEntry:
    last = None
    if r.run_id is not None:
        last = SyncLastRun(
            run_id=r.run_id,
            status=r.status,
            skip_reason=r.skip_reason,
            row_count=r.row_cnt,
            error=r.error,
            fail_seq=r.fail_seq,
            fail_item_name=r.fail_item_name,
            def_hist_id=r.def_hist_id,
            finished_at=r.finished_at,
        )
    return SyncStateEntry(
        registration_id=r.reg_id,
        registration_deleted=r.deleted,
        project_display_name=r.project_name,
        revision_name=r.revision_name,
        state=sync_state(r.req_seq, r.done_seq, r.failed, r.status),
        event=r.event if r.req_seq > r.done_seq else None,
        try_count=r.tries,
        next_run_at=r.next_run_at,
        last_run=last,
    )


def states(
    conn,
    system_id: int,
    viewer_team: str | None,
    fail_only: bool,
    q: str | None,
    cursor: str | None,
    limit: int,
) -> SyncStatesOut:
    after = _decode(cursor) if cursor else None
    rows = repo.states(conn, system_id, viewer_team, q, fail_only, after, limit + 1)
    page = rows[:limit]
    total, failed = repo.counts(conn, system_id, viewer_team, q)
    return SyncStatesOut(
        counts=SyncCounts(all=total, fail=failed),
        entries=[_state_entry(r) for r in page],
        next_cursor=_encode(page[-1]) if len(rows) > limit else None,
    )


def runs(conn, reg_id: int, cursor: str | None, limit: int) -> SyncRunsOut:
    """Attempts stay after their Registration is deleted, so no 404 for a deleted one."""
    rows = repo.runs(conn, reg_id, _int_cursor(cursor), limit + 1)
    page = rows[:limit]
    keys = list(SyncRunEntry.model_fields)
    return SyncRunsOut(
        entries=[SyncRunEntry(**dict(zip(keys, r, strict=True))) for r in page],
        next_cursor=str(page[-1][0]) if len(rows) > limit else None,
    )


def _hist_entry(h: repo.HistEntry) -> SyncHistEntry:
    return SyncHistEntry(
        hist_id=h.hist_id,
        use=h.use,
        statements=[
            SyncHistStatement(seq=seq, sql_text=sql, section_key=key)
            for seq, sql, key in h.statements
        ],
        changed_by=h.changed_by,
        changed_at=h.changed_at,
    )


def history(conn, system_id: int, cursor: str | None, limit: int) -> SyncHistoryOut:
    rows = repo.history(conn, system_id, _int_cursor(cursor), limit + 1)
    page = rows[:limit]
    return SyncHistoryOut(
        entries=[_hist_entry(h) for h in page],
        next_cursor=str(page[-1].hist_id) if len(rows) > limit else None,
    )


def hist_one(conn, hist_id: int) -> SyncHistEntry:
    found = repo.hist_one(conn, hist_id)
    if found is None:
        raise ApiError(404, "NOT_FOUND", "변경 이력이 없습니다")
    return _hist_entry(found)
