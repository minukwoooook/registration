"""The input-complete mail (spec.md → 등록 완료 알림).

Called by `registrations.recompute` in the transaction that records the status change, so a
rollback takes the mails with it. The recipients of one mail share it (spec.md → 메일 수신자).

Default System auto-registration runs inside `bundled()`: the Registrations that are complete
on creation are collected and, per recipient and Project/Revision, mailed as one bundle (a single
one stays a normal mail). Recipients whose mail reads the same are put into one mail.
"""

from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from typing import TYPE_CHECKING

from app import clock, mail
from app.engine import ready_mail as rules
from app.engine.ready_mail import BodyRow, BodySection
from app.repositories import users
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


def _one(ready: _Ready, now: str) -> tuple[str, str]:
    """(subject, body) of the mail of one Registration."""
    name = ready.ctx.system.system_name
    project = mail.project_label(ready.ctx.project)
    link = mail.default_link(f"/registrations/{ready.reg.id}")
    body = rules.render_body(
        link, project, ready.revision, name, now, _sections(ready.ctx, ready.state)
    )
    return f"[Registered] {_where(project, ready.revision)} · {name}", body


def _bundle(readies: list[_Ready], now: str) -> tuple[str, str]:
    """(subject, body) of the bundle of Registrations made together."""
    first = readies[0]
    project = mail.project_label(first.ctx.project)
    link = mail.default_link(f"/projects/{first.ctx.project.id}")
    names = [
        r.ctx.system.system_name for r in sorted(readies, key=lambda r: r.ctx.system.system_code)
    ]
    body = rules.render_bundle_body(link, project, first.revision, names, now)
    return f"[Registered] {_where(project, first.revision)} · {len(names)} Systems", body


def notify(conn, reg: RegRow, ctx: "Ctx", state: "State") -> None:
    ready = _Ready(reg, ctx, state)
    pending = _pending.get()
    if pending is not None and reg.origin == "DEFAULT_SYS":
        pending.append(ready)
        return
    emails = [e for e, _ in users.contacts(conn, ready.recipients()).values() if e]
    if emails:
        subject, body = _one(ready, _now())
        mail.send_grouped(conn, [(", ".join(sorted(emails)), subject, body)])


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
    now = _now()
    mails = []
    for key in sorted(groups):
        email = contacts.get(key[0], (None, ""))[0]
        if not email:
            continue
        readies = groups[key]
        subject, body = _one(readies[0], now) if len(readies) == 1 else _bundle(readies, now)
        mails.append((email, subject, body))
    mail.send_grouped(conn, mails)
