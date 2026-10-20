"""The input-complete mail (spec.md → 입력 완료 알림).

Called by `registrations.recompute` in the transaction that records the status change, so a
rollback takes the mails with it. One mail per recipient, in the recipient's team Alias.

Default System auto-registration runs inside `bundled()`: the Registrations that are complete
on creation are collected and, per recipient and Project/Revision, mailed as one bundle (a single
one stays a normal mail).
"""

from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from typing import TYPE_CHECKING

from app import clock, mail
from app.engine import ready_mail as rules
from app.engine.ready_mail import BodyRow, BodySection
from app.repositories import projects, users
from app.repositories.registrations import RegRow

if TYPE_CHECKING:
    from app.services.registrations import Ctx, State


@dataclass
class _Ready:
    reg: RegRow
    ctx: "Ctx"
    state: "State"

    def recipients(self) -> list[str]:
        owners = [o.user_id for o in self.ctx.system.owners]
        return rules.recipients(
            self.reg.origin, self.reg.created_by, self.ctx.project.created_by, owners
        )

    @property
    def revision(self) -> str | None:
        return self.ctx.revision.name if self.ctx.revision else None


_pending: ContextVar["list[_Ready] | None"] = ContextVar("ready_mail_pending", default=None)


def _sections(ctx: "Ctx", state: "State") -> list[BodySection]:
    out = []
    for s in ctx.defn.sections:
        if not s.inputs:  # not shown to the PM (spec.md → Section)
            continue
        items: list[str | None] = [None]
        if s.subcat_type is not None:
            items = list(state.items.get(s.section_key, []))
        rows = [
            BodyRow(
                item if s.subcat_type is not None else None,
                i.label,
                state.value((i.input_key, item)),
            )
            for item in items
            for i in s.inputs
        ]
        out.append(BodySection(s.name, s.subcat_type is not None, rows))
    return out


def _now() -> str:
    return clock.now().strftime("%Y-%m-%d %H:%M")


def _where(project: str, revision: str | None) -> str:
    return project if revision is None else f"{project}/{revision}"


def _alias(conn, ready: _Ready, team: str) -> str:
    aliases = {a.team_code: a.alias for a in projects.aliases(conn, ready.ctx.project.id)}
    return aliases.get(team, ready.ctx.project.name)


def _send_one(conn, email: str, team: str, ready: _Ready) -> None:
    name = ready.ctx.system.system_name
    project = _alias(conn, ready, team)
    link = mail.default_link(f"/registrations/{ready.reg.id}")
    body = rules.render_body(
        link, project, ready.revision, name, _now(), _sections(ready.ctx, ready.state)
    )
    mail.send(conn, email, f"[입력 완료] {_where(project, ready.revision)} · {name}", body)


def _send_bundle(conn, email: str, team: str, readies: list[_Ready]) -> None:
    first = readies[0]
    project = _alias(conn, first, team)
    link = mail.default_link(f"/projects/{first.ctx.project.id}")
    names = [
        r.ctx.system.system_name for r in sorted(readies, key=lambda r: r.ctx.system.system_code)
    ]
    body = rules.render_bundle_body(link, project, first.revision, names, _now())
    subject = f"[입력 완료] {_where(project, first.revision)} · System {len(names)}건"
    mail.send(conn, email, subject, body)


def notify(conn, reg: RegRow, ctx: "Ctx", state: "State") -> None:
    ready = _Ready(reg, ctx, state)
    pending = _pending.get()
    if pending is not None and reg.origin == "DEFAULT_SYS":
        pending.append(ready)
        return
    for _, (email, team) in sorted(users.contacts(conn, ready.recipients()).items()):
        if email:
            _send_one(conn, email, team, ready)


@contextmanager
def bundled(conn):
    """Collect the mails of Default System Registrations made inside; send them on a clean exit."""
    pending: list[_Ready] = []
    token = _pending.set(pending)
    try:
        yield
    finally:
        _pending.reset(token)
    _flush(conn, pending)


def _flush(conn, pending: list[_Ready]) -> None:
    groups: dict[tuple[str, int, int], list[_Ready]] = {}
    for ready in pending:
        project, revision = ready.ctx.project.id, ready.reg.revision_id or 0
        for user_id in ready.recipients():
            groups.setdefault((user_id, project, revision), []).append(ready)
    contacts = users.contacts(conn, sorted({key[0] for key in groups}))
    for key in sorted(groups):
        email, team = contacts.get(key[0], (None, ""))
        if not email:
            continue
        readies = groups[key]
        if len(readies) == 1:
            _send_one(conn, email, team, readies[0])
        else:
            _send_bundle(conn, email, team, readies)
