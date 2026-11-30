"""Health Check (spec.md → 시스템 현황 (Health Check) 페이지): the System's check query and
running checks (one Registration, or every target for the job and [지금 체크])."""

from collections.abc import Callable
from datetime import datetime, time, timedelta

from app import clock, mail
from app.api.errors import ApiError
from app.auth.adapter import CurrentUser
from app.engine import health as rules
from app.engine import query_executor
from app.engine.draft_validator import health_bind_violations
from app.engine.project_rules import display_name
from app.engine.query_executor import QueryPurpose, QueryRejected
from app.models.health import (
    CheckOut,
    HealthBind,
    HealthBindsOut,
    HealthHistoryOut,
    HealthItem,
    HealthQueryOut,
    HealthQueryPut,
    HistoryEntry,
    PurgeOut,
)
from app.models.systems import Definition, Scope, SystemOut
from app.repositories import (
    admin_queries,
    projects,
    revisions,
    sync_run,
    systems,
    users,
    versioning,
)
from app.repositories import health as repo
from app.repositories import job_runner as job_runs
from app.repositories import registrations as reg_repo
from app.repositories.health import Target
from app.services import registrations

JOB_USER = "health-check"  # who stored a result (no user runs the query, spec → :user_id)
# The placeholders in S8's example query, to be replaced before it can run.
TEMPLATE_PLACEHOLDERS = ("<STATUS_COLUMN>", "<MESSAGE_COLUMN>", "<YOUR_STATUS_TABLE>")


def latest_definition(conn, system_id: int) -> Definition | None:
    """The latest published version, or the Draft before the first publish."""
    v = versioning.latest_published(conn, system_id)
    vid = v.version_id if v else versioning.draft_id(conn, system_id)
    return versioning.load_definition(conn, vid) if vid else None


def check_sql(conn, system: SystemOut, sql: str) -> None:
    """422 unless `sql` fits a Health Check query of the System."""
    left = [p for p in TEMPLATE_PLACEHOLDERS if p in sql.upper()]
    if left:
        raise QueryRejected([("TEMPLATE_PLACEHOLDER", p) for p in left])
    binds = query_executor.validate(sql, QueryPurpose.HEALTH)
    bad = health_bind_violations(binds, latest_definition(conn, system.id), system.scope)
    if bad:
        raise QueryRejected([("BIND_NOT_ALLOWED", b) for b in bad])


def scope_violations(conn, system_id: int, new_scope) -> list[dict]:
    """Fields for a Scope change the System's Health Check query would not fit."""
    q = repo.check_query(conn, system_id)
    if q.sql_text is None:
        return []
    try:
        binds = query_executor.validate(q.sql_text, QueryPurpose.HEALTH)
    except QueryRejected:
        return []
    bad = health_bind_violations(binds, latest_definition(conn, system_id), new_scope)
    return [{"field": "healthQuery", "reason": "BIND_NOT_ALLOWED", "detail": b} for b in bad]


_SEVERITY = {"FAIL": 0, "WARN": 1, "OK": 2}
RECENT_ITEMS = 10


def get_query(conn, system_id: int, viewer_team: str | None) -> HealthQueryOut:
    """The S8 상태 체크 tab: the query and latest results (worst first)."""
    q = repo.check_query(conn, system_id)
    aliases = projects.all_aliases(conn)
    regs = repo.in_progress(conn, system_id)

    def label(r: repo.SystemReg) -> str:
        name = display_name(r.project_name, aliases.get(r.project_id, {}), viewer_team)
        return f"{name}/{r.revision_name}" if r.revision_name else name

    checked = sorted((r for r in regs if r.latest), key=lambda r: _SEVERITY[r.latest.status])
    items = [
        HealthItem(
            registration_id=r.reg_id,
            label=label(r),
            status=r.latest.status,
            message=r.latest.message,
            streak=r.latest.fail_count,
            checked_at=r.latest.checked_at,
        )
        for r in checked[:RECENT_ITEMS]
    ]
    return HealthQueryOut(
        sql_text=q.sql_text,
        use=q.use,
        recent=repo.recent(conn, system_id),
        items=items,
    )


def put_query(conn, system: SystemOut, body: HealthQueryPut, user: CurrentUser) -> HealthQueryOut:
    user_id = user.user_id
    if body.use and body.sql_text is None:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "사용하려면 쿼리가 필요합니다",
            [{"field": "sqlText", "reason": "REQUIRED"}],
        )
    current = repo.check_query(conn, system.id)
    query_id = current.query_id
    if body.sql_text is not None:
        check_sql(conn, system, body.sql_text)
        if query_id is None:
            query_id = admin_queries.insert(conn, QueryPurpose.HEALTH, body.sql_text, user_id)
        else:
            admin_queries.update_sql(conn, query_id, body.sql_text, user_id)
    repo.set_check_query(conn, system.id, query_id if body.sql_text else None, body.use, user_id)
    if body.sql_text is None and query_id is not None:
        admin_queries.delete(conn, query_id)
    return get_query(conn, system.id, user.team_code)


# --- running checks --------------------------------------------------------------------------


def _binds(conn, reg_id: int) -> tuple[dict, registrations.Ctx]:
    """:project_code, :revision and every common Section value (spec → binds of a Health Check).
    An empty value binds NULL."""
    reg = registrations.reg_or_404(conn, reg_id)
    ctx = registrations.reg_context(conn, reg)
    state = registrations.load_state(conn, reg_id, ctx)
    out = {
        "project_code": ctx.project.code,
        "revision": ctx.revision.name if ctx.revision else None,
    }
    for key, (_, section) in ctx.inputs.items():
        if section.subcat_type is None:
            value = state.value((key, None))
            out[f"in_{key}"] = value[0] if value else None
    return out, ctx


def judge_sql(conn, sql: str, binds: dict) -> tuple[str, str]:
    """(OK | WARN | FAIL, message) of a check query; an error running it is a FAIL."""
    try:
        result = query_executor.execute(conn, sql, QueryPurpose.HEALTH, binds)
    except QueryRejected as e:
        detail = ", ".join(f"{f['reason']} {f['detail'] or ''}".strip() for f in e.fields)
        return rules.query_failed(detail)
    return rules.judge(result.columns, result.rows)


def _mail_owners(conn, ctx: registrations.Ctx, reg_id: int, out: CheckOut, link_base: str):
    owners = [o.user_id for o in systems.get(conn, ctx.system.id).owners]
    link = mail.link(link_base, f"/registrations/{reg_id}")
    emails = sorted(e for e, _ in users.contacts(conn, owners).values() if e)
    if not emails:
        return
    where = mail.project_label(ctx.project)
    if ctx.revision:
        where = f"{where}/{ctx.revision.name}"
    subject = f"[상태 체크 오류] {where} · {ctx.system.system_name}"
    body = "\n".join(
        [
            f"{where}의 {ctx.system.system_name} 상태 체크가 연속 {out.streak}회 실패했습니다.",
            f"메시지: {out.message}",
            f"마지막 체크: {out.checked_at:%Y-%m-%d %H:%M}",
            f"바로가기: {link}",
        ]
    )
    mail.send_grouped(conn, [(", ".join(emails), subject, body)])


def _check(conn, target: Target, link_base: str, by: str) -> CheckOut:
    binds, ctx = _binds(conn, target.reg_id)
    status, message = judge_sql(conn, target.sql_text, binds)
    streak = rules.next_streak(repo.streak(conn, target.reg_id), status)
    at = repo.save(conn, target.reg_id, status, message, streak, by)
    out = CheckOut(status=status, message=message, streak=streak, checked_at=at)
    if rules.should_mail(streak):
        _mail_owners(conn, ctx, target.reg_id, out, link_base)
    return out


def run_one(conn, reg_id: int, link_base: str, user_id: str) -> CheckOut:
    registrations.reg_or_404(conn, reg_id)
    found = repo.targets(conn, reg_id)
    if not found:
        raise ApiError(409, "RULE_VIOLATION", "This isn't a health check target")
    return _check(conn, found[0], link_base, user_id)


def run_all(
    conn,
    link_base: str,
    by: str = JOB_USER,
    started: Callable[[int], None] | None = None,
    checked: Callable[[], None] | None = None,
) -> int:
    """Check every target; returns how many. `started(total)` and `checked()` report progress
    (the job runner commits there)."""
    found = repo.targets(conn)
    if started:
        started(len(found))
    for target in found:
        _check(conn, target, link_base, by)
        if checked:
            checked()
    return len(found)


def sample(
    conn, project_id: int | None, revision_id: int | None
) -> tuple[projects.ProjectRow | None, revisions.RevisionRow | None]:
    """The sample Project and Revision of a query test (404 / 400 when they do not match)."""
    p = projects.get(conn, project_id) if project_id is not None else None
    if project_id is not None and p is None:
        raise ApiError(404, "NOT_FOUND", "샘플 Project가 없습니다")
    r = revisions.get(conn, revision_id) if revision_id is not None else None
    if revision_id is not None and (r is None or r.project_id != project_id):
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "샘플 Revision이 샘플 Project에 없습니다",
            [{"field": "sampleRevisionId", "reason": "NOT_IN_PROJECT"}],
        )
    return p, r


def bind_rows(
    conn, system: SystemOut, project_id: int | None, revision_id: int | None
) -> HealthBindsOut:
    """The binds the check query may use and the sample's values (S8 바인드 표): codes of the
    sample, and the values saved on this System's Registration there, if any."""
    p, r = sample(conn, project_id, revision_id)
    reg_id = reg_repo.find(conn, system.id, p.id, r.id if r else None) if p else None
    saved = _binds(conn, reg_id)[0] if reg_id else {}
    rows = [
        HealthBind(name="project_code", label="Project 코드", value=p and p.code, editable=False)
    ]
    if system.scope != Scope.P:
        rows.append(
            HealthBind(name="revision", label="Revision", value=r and r.name, editable=False)
        )
    defn = latest_definition(conn, system.id)
    for section in defn.sections if defn else []:
        for inp in section.inputs if section.subcat_type is None else []:
            name = f"in_{inp.input_key}"
            if not health_bind_violations([name], defn, system.scope):
                rows.append(
                    HealthBind(name=name, label=inp.label, value=saved.get(name), editable=True)
                )
    return HealthBindsOut(registration_id=reg_id, binds=rows)


# --- history ---------------------------------------------------------------------------------

RETENTION_DAYS = 90


def history(conn, reg_id: int, cursor: str | None, limit: int) -> HealthHistoryOut:
    registrations.reg_or_404(conn, reg_id)
    try:
        before = int(cursor) if cursor else None
    except ValueError:
        raise ApiError(
            400, "VALIDATION_FAILED", "Invalid cursor", [{"field": "cursor", "reason": "BAD"}]
        ) from None
    rows = repo.history(conn, reg_id, before, limit + 1)
    page = rows[:limit]
    entries = [HistoryEntry(status=r[1], message=r[2], checked_at=r[3]) for r in page]
    return HealthHistoryOut(
        entries=entries, next_cursor=str(page[-1][0]) if len(rows) > limit else None
    )


def purge(conn) -> PurgeOut:
    """purge-history: results, finished jobs and Sync attempts older than 90 days, and the Sync
    states of deleted Registrations untouched for 90 days."""
    before = datetime.combine(clock.today() - timedelta(days=RETENTION_DAYS), time())
    sync_runs, sync_states = sync_run.purge(conn, before)
    return PurgeOut(
        health_hist=repo.purge(conn, before),
        job_runs=job_runs.purge(conn, before),
        sync_runs=sync_runs,
        sync_states=sync_states,
    )
