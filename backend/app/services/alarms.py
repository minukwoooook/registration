"""Milestone Alarm Rules (CRUD, next send) and the milestone-alarm job (spec.md → Milestone 알람).

The job mails, per due step, every recipient not mailed yet: NOTI_LOG keeps each
(rule, Project, Revision, step, recipient) to one mail. A P System logs no Revision.
"""

import oracledb

from app import clock, mail
from app.api.errors import ApiError
from app.engine.recommend import mail_step, milestone_date, next_send
from app.models.defaults import AlarmRuleIn, AlarmRuleOut, AlarmRulePatch, NextSend
from app.repositories import alarms as repo
from app.repositories import users
from app.repositories.alarms import RuleRow
from app.services import recommendations
from app.services.defaults import check_product_types
from app.services.recommendations import ProjectView, World
from app.services.registrations import display_name

_STATUS_TEXT = {
    None: "Not added",
    "INCOMPLETE": "Needs input",
    "IN_PROGRESS": "Registered",
    "DONE": "Support ended",
    "DEACTIVATED": "Deactivated",
}


def _rule_or_404(conn, system_id: int, rule_id: int) -> RuleRow:
    r = repo.get(conn, rule_id)
    if r is None or r.system_id != system_id:
        raise ApiError(404, "NOT_FOUND", "알람 규칙이 없습니다")
    return r


def _days(days: list[int]) -> list[int]:
    bad = [i for i, n in enumerate(days) if n < 1]
    if bad:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "사전 알림 일수는 1 이상이어야 합니다",
            [{"field": f"days.{i}", "reason": "OUT_OF_RANGE"} for i in bad],
        )
    return sorted(set(days), reverse=True)


def _duplicate() -> ApiError:
    return ApiError(409, "RULE_VIOLATION", "같은 Product Type과 Milestone의 규칙이 이미 있습니다")


def _targets(world: World, views: list[ProjectView], rule: RuleRow):
    """(view, revision, registration or None) the rule may still mail about: open Projects of
    its Product Type, cells unregistered or INCOMPLETE."""
    s = world.facts.get(rule.system_id)
    if s is None or not s.eligible:
        return
    for view in views:
        if view.facts.closed or view.project.product_type != rule.product_type:
            continue
        for rev in [None] if s.scope == "P" else view.facts.revisions:
            b = view.regs.get((s.id, rev))
            if b is None or b.status == "INCOMPLETE":
                yield view, rev, b


def _label(conn, view: ProjectView, revision_id: int | None, team: str | None) -> str:
    return _where(display_name(conn, view.project, team), view, revision_id)


def _where(name: str, view: ProjectView, revision_id: int | None) -> str:
    rev = next((r.name for r in view.revisions if r.id == revision_id), None)
    return f"{name}/{rev}" if rev else name


def _next_send(conn, world, views, rule: RuleRow, team: str | None) -> NextSend | None:
    today = clock.today()
    sent = repo.sent_steps(conn, rule.id)
    best = None
    for view, rev, _ in _targets(world, views, rule):
        ms = milestone_date(view.facts, world.facts[rule.system_id], rev, rule.milestone)
        if ms is None:
            continue
        found = next_send(ms, rule.days, today, sent.get((view.project.id, rev), set()))
        if found and (best is None or found[0] < best[0][0]):
            best = (found, view, rev)
    if best is None:
        return None
    (when, n), view, rev = best
    return NextSend(date=when, days_before=n, label=_label(conn, view, rev, team))


def list_rules(conn, system_id: int, team: str | None) -> list[AlarmRuleOut]:
    world = recommendations.load_world(conn)
    views = recommendations.load_projects(conn)
    return [
        AlarmRuleOut(
            id=r.id,
            product_type=r.product_type,
            milestone=r.milestone,
            days=list(r.days),
            next_send=_next_send(conn, world, views, r, team),
        )
        for r in repo.list_for(conn, system_id)
    ]


def _out(conn, system_id: int, rule_id: int, team: str | None) -> AlarmRuleOut:
    return next(r for r in list_rules(conn, system_id, team) if r.id == rule_id)


def create(conn, system_id: int, body: AlarmRuleIn, user) -> AlarmRuleOut:
    check_product_types(conn, [body.product_type], "productType")
    days = _days(body.days)
    try:
        rule_id = repo.insert(conn, system_id, body.product_type, body.milestone, user.user_id)
    except oracledb.IntegrityError:
        raise _duplicate() from None
    repo.set_days(conn, rule_id, days, user.user_id)
    return _out(conn, system_id, rule_id, user.team_code)


def update(conn, system_id: int, rule_id: int, body: AlarmRulePatch, user) -> AlarmRuleOut:
    r = _rule_or_404(conn, system_id, rule_id)
    if body.product_type is not None:
        check_product_types(conn, [body.product_type], "productType")
    try:
        repo.update(
            conn,
            rule_id,
            body.product_type or r.product_type,
            body.milestone or r.milestone,
            user.user_id,
        )
    except oracledb.IntegrityError:
        raise _duplicate() from None
    if body.days is not None:
        repo.set_days(conn, rule_id, _days(body.days), user.user_id)
    return _out(conn, system_id, rule_id, user.team_code)


def delete(conn, system_id: int, rule_id: int) -> None:
    _rule_or_404(conn, system_id, rule_id)
    repo.delete(conn, rule_id)


# --- milestone-alarm job ---------------------------------------------------------------------


def _path(view: ProjectView, system_id: int, rev: int | None, reg) -> str:
    if reg is not None:
        return f"/registrations/{reg.id}"
    revision = f"revision={rev}&" if rev is not None else ""
    return f"/projects/{view.project.id}/systems/new?{revision}system={system_id}"


def _recipients(world: World, view: ProjectView, system_id: int) -> set[str]:
    """Project creator, everyone who registered a System in the Project (so also the
    Registration's creator), and the System Owners."""
    out = {b.created_by for b in view.regs.values() if b.created_by}
    out |= {o.user_id for o in world.systems[system_id].owners}
    if view.project.created_by:
        out.add(view.project.created_by)
    return out


def _body(world, view, rule, rev, reg, n, left, ms, link_base) -> tuple[str, str]:
    s = world.systems[rule.system_id]
    where = _where(mail.project_label(view.project), view, rev)
    subject = f"[Action needed] Add {s.system_name} to {where} by {rule.milestone} (D-{n})"
    state = (
        "Not added"
        if reg is None
        else f"Needs input ({reg.missing_count} {'field' if reg.missing_count == 1 else 'fields'})"
    )
    lines = [
        f"Please add or complete {s.system_name} for {where}.",
        f"Milestone {rule.milestone}: {ms.isoformat()} ({'D-day' if left == 0 else f'D-{left}'})",
        f"Status: {state}",
    ]
    pred_ids = world.preds.get(s.id, [])
    if pred_ids:
        lines.append("Predecessors:")
        for p in sorted(pred_ids, key=lambda x: world.systems[x].system_code):
            ps = world.systems[p]
            if s.scope == "P" and ps.scope == "PR":  # spec.md → PR 선행 → P 후행
                lines.append(f"- {ps.system_name} (per Revision):")
                for r in view.revisions:
                    pb = view.regs.get((p, r.id))
                    text = _STATUS_TEXT[pb.status if pb else None]
                    if pb is None:
                        text += f" · Add: {mail.link(link_base, _path(view, p, r.id, None))}"
                    lines.append(f"  - {r.name}: {text}")
                continue
            pb = view.regs.get((p, None if ps.scope == "P" else rev))
            text = _STATUS_TEXT[pb.status if pb else None]
            lines.append(f"- {ps.system_name}: {text}")
    lines.append(f"Open: {mail.link(link_base, _path(view, rule.system_id, rev, reg))}")
    return subject, "\n".join(lines)


def run(conn, link_base: str) -> int:
    """Mail every due step not mailed yet; returns how many mails went in."""
    today = clock.today()
    world = recommendations.load_world(conn)
    views = recommendations.load_projects(conn)
    sent = 0
    for rule in world.rules:
        for view, rev, reg in list(_targets(world, views, rule)):
            ms = milestone_date(view.facts, world.facts[rule.system_id], rev, rule.milestone)
            n = mail_step(ms, rule.days, today) if ms else None
            if n is None:
                continue
            todo = _recipients(world, view, rule.system_id)
            todo -= repo.logged_users(conn, rule.id, view.project.id, rev, n)
            addresses = []
            for user_id, (email, _) in sorted(users.contacts(conn, sorted(todo)).items()):
                repo.log(conn, rule.id, view.project.id, rev, n, user_id)
                if email:
                    addresses.append(email)
            if addresses:  # the same mail for everyone: one mail (spec.md → 메일 수신자)
                left = (ms - today).days
                subject, body = _body(world, view, rule, rev, reg, n, left, ms, link_base)
                sent += mail.send_grouped(conn, [(", ".join(addresses), subject, body)])
    return sent
