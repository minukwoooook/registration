"""Runs a Registration's Sync Query (spec.md → Sync Query → 실행, 실행과 재시도; architecture.md →
sync runner ③–⑦). The Sync worker calls `run` with the Sync pool.

Each attempt uses two connections: the run connection holds the Registration's lock row and runs
the statements in one transaction; the admin connection records the start and any failure, so a
failure is recorded even after a timeout closed the run connection. SYNC_STATE is only changed
by single conditional UPDATEs, and the run connection touches it right before its commit.
"""

import time

import oracledb

from app import mail
from app.config import Settings
from app.engine import query_executor
from app.engine.query_executor import QueryRejected, SyncDbError
from app.engine.sync_rules import sync_binds
from app.repositories import projects, revisions, systems, users
from app.repositories import registrations as reg_repo
from app.repositories import sync_run as repo
from app.services import registrations, sync_worker
from app.services.sync_worker import SyncWorker

TIMEOUT_MS = 30_000  # the whole statement list
MAX_TRIES = 3
RETRY_MINUTES = 5
CUT_OFF_MINUTES = 30
# Errors of the definition or the grants: the same for every Registration of the System.
STOP_CODES = {"ORA-00942", "ORA-01031", "ORA-00904"}


SHUTDOWN_WAIT_S = 30


def start(settings: Settings) -> tuple[SyncWorker, oracledb.ConnectionPool] | None:
    """At startup: the Sync pool (same account, two connections per worker, apart from the
    request pool) and the process's Sync worker. None when SYNC_WORKERS is 0."""
    if settings.sync_workers <= 0:
        return None
    pool = oracledb.create_pool(
        user=settings.db_user,
        password=settings.db_password,
        dsn=settings.db_dsn,
        min=0,
        max=settings.sync_workers * 2,
        increment=1,
    )
    worker = SyncWorker(
        lambda reg_id: run(pool, reg_id),
        workers=settings.sync_workers,
        queue_size=settings.sync_queue_size,
    )
    sync_worker.install(worker)
    return worker, pool


def stop(started: tuple[SyncWorker, oracledb.ConnectionPool] | None) -> None:
    """At shutdown: no new hand-offs, the running attempts get up to 30 s. What is still queued
    stays in SYNC_STATE for sync-retry."""
    sync_worker.install(None)
    if started is None:
        return
    worker, pool = started
    worker.shutdown(SHUTDOWN_WAIT_S)
    pool.close(force=True)


def run(pool: oracledb.ConnectionPool, reg_id: int) -> None:
    """Attempt until nothing is left; another attempt holding the lock carries on instead."""
    while _attempt(pool, reg_id):
        pass


def _attempt(pool: oracledb.ConnectionPool, reg_id: int) -> bool:
    """One attempt; True when, after the lock is released, a due request is left (⑦: checked
    only after releasing, so a save whose hand-off found the lock taken is never lost)."""
    with pool.acquire() as ex, pool.acquire() as adm:
        if not repo.take_lock(ex, reg_id):
            return False
        try:
            d = repo.due(adm, reg_id)
            if d is not None:
                run_id = repo.start(adm, reg_id, d)
                adm.commit()
                _execute(ex, adm, reg_id, d, run_id)
        finally:
            if ex.is_healthy():
                ex.rollback()
    with pool.acquire() as conn:
        return repo.due(conn, reg_id) is not None


def _skip_reason(defn: repo.Definition | None, reg: reg_repo.RegRow | None) -> str | None:
    if defn is None or not defn.use or not defn.statements:
        return "SYNC_OFF"
    if reg is None:
        return "REG_DELETED"
    if reg.status != "IN_PROGRESS":
        return "NOT_IN_PROGRESS"
    return None


def _execute(ex, adm, reg_id: int, d: repo.Due, run_id: int) -> None:
    deadline = time.monotonic() + TIMEOUT_MS / 1000
    hist_id = seq = item = None
    try:
        defn = repo.definition(ex, d.system_id)
        reg = reg_repo.get(ex, reg_id)
        reason = _skip_reason(defn, reg)
        if reason:
            repo.skip(ex, reg_id, run_id, d.req_seq, reason, defn.hist_id if defn else None)
            ex.commit()
            return
        hist_id = defn.hist_id
        # Values and Items are read once; every statement binds the same ones.
        ctx = registrations.reg_context(ex, reg)
        state = registrations.load_state(ex, reg_id, ctx)
        cells = {c: v for c, (v, _) in state.cells.items()}
        revision = ctx.revision.name if ctx.revision else None
        section_keys = {sid: key for key, sid in ctx.section_ids.items()}
        rows = 0
        for st in defn.statements:
            seq = st.seq
            per = (
                [None]
                if st.section_id is None
                else state.items.get(section_keys.get(st.section_id), [])
            )
            for item in per:
                left_ms = int((deadline - time.monotonic()) * 1000)
                if left_ms <= 0:
                    raise SyncDbError(None, f"제한 시간 {TIMEOUT_MS // 1000}초 초과", timeout=True)
                binds = sync_binds(ctx.project.code, revision, cells, item)
                rows += query_executor.execute_sync(ex, st.sql_text, binds, timeout_ms=left_ms)
            item = None
        repo.succeed(ex, reg_id, run_id, d.req_seq, hist_id, rows)
        ex.commit()
    except (QueryRejected, SyncDbError) as e:
        if ex.is_healthy():
            ex.rollback()
        _fail(adm, reg_id, d, run_id, hist_id, seq, item, e)


def _message(e: QueryRejected | SyncDbError) -> str:
    if isinstance(e, QueryRejected):
        return ", ".join(f"{f['reason']} {f['detail'] or ''}".strip() for f in e.fields)
    return e.message


def _fail(adm, reg_id: int, d: repo.Due, run_id: int, hist_id, seq, item, e) -> None:
    error = _message(e)
    if isinstance(e, QueryRejected) or e.code in STOP_CODES:
        # The request stays waiting with its tries; resuming the System runs it.
        if repo.stop_system(adm, d.system_id, run_id):
            _stop_mail(adm, d.system_id, reg_id, error, seq)
    else:
        repo.count_failure(
            adm, reg_id, run_id, d.req_seq, max_tries=MAX_TRIES, retry_minutes=RETRY_MINUTES
        )
    repo.close_failed(adm, run_id, error, seq, item, hist_id)
    adm.commit()


def owner_emails(conn, system) -> list[str]:
    """Sync mails go to the System Owners only (spec.md → Sync Query → 실패 메일)."""
    return sorted(
        e for e, _ in users.contacts(conn, [o.user_id for o in system.owners]).values() if e
    )


def reg_label(conn, reg: reg_repo.RegRow | None) -> str:
    """Project/Revision as in the input-complete mail; a P System has no Revision."""
    if reg is None:
        return "(삭제됨)"
    where = mail.project_label(projects.get(conn, reg.project_id))
    if reg.revision_id:
        where = f"{where}/{revisions.get(conn, reg.revision_id).name}"
    return where


def _stop_mail(conn, system_id: int, reg_id: int, error: str, seq: int | None) -> None:
    """`[Sync 멈춤]` to the System Owners (spec.md → Sync Query → 실패 메일)."""
    system = systems.get(conn, system_id)
    emails = owner_emails(conn, system)
    if not emails:
        return
    where = reg_label(conn, reg_repo.get(conn, reg_id))
    with conn.cursor() as cur:
        cur.execute("SELECT SYNC_STOP_AT FROM R_SYS_SYSTEM WHERE SYSTEM_ID = :s", s=system_id)
        (stopped_at,) = cur.fetchone()
    body = "\n".join(
        [
            f"{system.system_name}의 Sync가 멈췄습니다. 고칠 때까지 실행하지 않습니다.",
            f"오류: {error}",
            f"실패한 문장: {seq if seq is not None else '-'}번",
            f"Registration: {where}",
            f"멈춘 시각: {stopped_at:%Y-%m-%d %H:%M}",
            "고친 뒤 Sync 탭에서 [재개]를 누르세요.",
            f"바로가기: {mail.default_link(f'/admin/systems/{system_id}?tab=sync')}",
        ]
    )
    mail.send_grouped(conn, [(", ".join(emails), f"[Sync 멈춤] {system.system_name}", body)])


def recover_cut_off(conn) -> int:
    """`sync-retry`: a RUNNING attempt older than 30 minutes whose lock is free was cut off. It
    counts as one failure while it is still the last attempt; it is closed either way."""
    closed = 0
    for run_id, reg_id, req_seq in repo.cut_off(conn, CUT_OFF_MINUTES):
        if not repo.lock_free(conn, reg_id):
            continue
        repo.count_failure(
            conn, reg_id, run_id, req_seq, max_tries=MAX_TRIES, retry_minutes=RETRY_MINUTES
        )
        repo.close_failed(
            conn, run_id, f"{CUT_OFF_MINUTES}분 안에 끝나지 않음(끊김)", None, None, None
        )
        closed += 1
    return closed
