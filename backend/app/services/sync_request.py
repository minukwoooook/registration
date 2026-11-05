"""Sync requests from a recompute (spec.md → Sync Query → 트리거, 변경 번호).

Called by `registrations.recompute` after it stored the status, in the same transaction and
with the values it read after locking the Registration row.
"""

from typing import TYPE_CHECKING

from app.db import after_commit
from app.engine.sync_rules import fingerprint, request_event
from app.repositories import sync_request as repo
from app.repositories.registrations import RegRow
from app.services import sync_worker

if TYPE_CHECKING:
    from app.services.registrations import Ctx, State


def fingerprint_of(ctx: "Ctx", state: "State") -> str:
    """The bindable values: common cells and the cells of the Items in use."""
    active = {name for names in state.items.values() for name in names}
    cells = {c: v for c, (v, _) in state.cells.items() if c[1] is None or c[1] in active}
    revision = ctx.revision.name if ctx.revision else None
    return fingerprint(ctx.project.code, revision, cells, state.items)


def on_recompute(
    conn, reg: RegRow, ctx: "Ctx", state: "State", before: str | None, created: bool, user_id: str
) -> None:
    """`reg` carries the new status; `before` is the status the locked row had."""
    flags = repo.flags(conn, reg.system_id)
    if not flags.use:
        return
    fp = fingerprint_of(ctx, state)
    event = request_event(created, before, reg.status, repo.request_fp(conn, reg.id), fp)
    if event is None:
        return
    repo.raise_request(conn, reg.id, reg.system_id, fp, event, user_id)
    # A stopped System keeps its requests; resuming it hands them off (sync-retry).
    if not flags.stopped:
        reg_id = reg.id
        after_commit(conn, lambda: sync_worker.submit(reg_id))


def set_baseline(conn, reg: RegRow, ctx: "Ctx", state: "State", user_id: str) -> None:
    repo.set_baseline(conn, reg.id, reg.system_id, fingerprint_of(ctx, state), user_id)
