"""Batch job `sync-retry` (spec.md → Sync Query → 실행과 재시도, 실패 메일; architecture.md → 배치
작업): it never runs a Sync Query, it only closes cut-off attempts, mails new failures per System
and hands what is due to this process's Sync worker.
"""

from itertools import groupby

from app import mail
from app.db import commit
from app.engine.sync_rules import fail_mail
from app.models.sync import SyncRetryOut
from app.repositories import registrations as reg_repo
from app.repositories import sync_run as repo
from app.repositories import systems
from app.services import sync_runner, sync_worker


def run(conn) -> SyncRetryOut:
    recovered = sync_runner.recover_cut_off(conn)
    fail_mails = _fail_mails(conn)
    # The worker reads on its own connection: hand off only what this job has committed.
    commit(conn)
    due = repo.due_ids(conn)
    queued = sum(1 for reg_id in due[: sync_worker.free()] if sync_worker.submit(reg_id))
    return SyncRetryOut(
        recovered=recovered, fail_mails=fail_mails, queued=queued, pending=len(due) - queued
    )


def _line(conn, f: repo.NewFailure, reg: reg_repo.RegRow) -> str:
    where = f"문장 {f.fail_seq}" if f.fail_seq is not None else "문장 -"
    if f.fail_item_name:
        where = f"{where} ({f.fail_item_name})"
    at = f"{f.last_at:%Y-%m-%d %H:%M}" if f.last_at else "-"
    link = mail.default_link(f"/registrations/{reg.id}")
    return (
        f"- {sync_runner.reg_label(conn, reg)} · {f.error or '-'} · 시도 {f.tries}회 · {where}"
        f" · {at} · {link}"
    )


def _fail_mails(conn) -> int:
    """One `[Sync 실패]` per System for the failures since its last mail; each one is marked as
    sent in the same transaction, deleted Registrations and Systems without owners included."""
    sent = 0
    for system_id, group in groupby(repo.new_failures(conn), key=lambda f: f.system_id):
        failures = list(group)
        repo.mark_mailed(conn, [f.reg_id for f in failures])
        system = systems.get(conn, system_id)
        emails = sync_runner.owner_emails(conn, system) if system else []
        regs = [(f, reg_repo.get(conn, f.reg_id)) for f in failures]
        lines = [_line(conn, f, reg) for f, reg in regs if reg is not None]
        if not emails or not lines:
            continue
        link = mail.default_link(f"/admin/systems/{system_id}?tab=sync&result=fail")
        subject, body = fail_mail(system.system_name, lines, link)
        sent += mail.send_grouped(conn, [(", ".join(emails), subject, body)])
    return sent
