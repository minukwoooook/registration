"""Recommendations and Milestone alarm steps that need no DB (spec.md → 추천, Milestone 알람).

A cell is (System, Revision); a P System's cell has no Revision. The caller gathers the facts of
one Project; nothing here reads the clock (the caller passes "today").
"""

from dataclasses import dataclass, field
from datetime import date, timedelta

Cell = tuple[int, int | None]  # (system id, revision id)


@dataclass(frozen=True)
class SystemFacts:
    id: int
    name: str
    scope: str  # P / PR
    published: bool = True
    use: bool = True

    @property
    def eligible(self) -> bool:
        return self.published and self.use


@dataclass(frozen=True)
class RuleFacts:
    """An Alarm Rule of the Project's Product Type."""

    rule_id: int
    system_id: int
    milestone: str
    days: tuple[int, ...]


@dataclass
class ProjectFacts:
    product_type: str | None
    closed: bool
    revisions: list[int]
    registrations: dict[Cell, str]  # cell -> status (any status counts as registered)
    milestones: dict[int, dict[str, date]] = field(default_factory=dict)  # revision -> code -> date


@dataclass(frozen=True)
class Reason:
    kind: str  # DEFAULT_SYSTEM / ALARM_DUE / SUCCESSOR_OF_REGISTERED / PREDECESSOR_OF_REGISTERED
    milestone: str | None = None
    days_left: int | None = None
    predecessors: tuple[str, ...] = ()
    successors: tuple[str, ...] = ()  # PREDECESSOR_OF_REGISTERED: the registered P successors
    milestone_date: date | None = None  # ALARM_DUE: the Milestone the alarm counts to


def days_left(ms_date: date, today: date) -> int:
    return (ms_date - today).days


def mail_step(ms_date: date, days, today: date) -> int | None:
    """The step to mail about: the smallest N with 0 <= days left <= N (none once passed)."""
    left = days_left(ms_date, today)
    reached = [n for n in days if 0 <= left <= n]
    return min(reached) if reached else None


def next_send(ms_date: date, days, today: date, sent: set[int]) -> tuple[date, int] | None:
    """When the next mail goes out: today while the current step is unsent, else the date the
    next smaller step is reached."""
    left = days_left(ms_date, today)
    if left < 0:
        return None
    current = mail_step(ms_date, days, today)
    if current is not None and current not in sent:
        return today, current
    ahead = [n for n in days if n < left]
    if not ahead:
        return None
    n = max(ahead)
    return ms_date - timedelta(days=n), n


def milestone_date(p: ProjectFacts, system: SystemFacts, revision: int | None, code: str):
    """A PR System's Revision milestone, or for a P System the earliest of the Project's
    Revisions (spec.md → Milestone 알람). None when ERP has none."""
    revs = p.revisions if system.scope == "P" else [revision]
    dates = [p.milestones.get(r, {}).get(code) for r in revs]
    dates = [x for x in dates if x is not None]
    return min(dates) if dates else None


def alarm_for(
    p: ProjectFacts, system: SystemFacts, revision: int | None, rules, today: date
) -> tuple[str, int] | None:
    """The due alarm of a cell (days left <= the largest N, also past the Milestone): the
    Milestone and days left with the fewest days left among the System's rules."""
    due = []
    for rule in rules:
        if rule.system_id != system.id or not rule.days:
            continue
        ms = milestone_date(p, system, revision, rule.milestone)
        if ms is not None and days_left(ms, today) <= max(rule.days):
            due.append((days_left(ms, today), rule.milestone))
    if not due:
        return None
    left, code = min(due)
    return code, left


def _cells(p: ProjectFacts, system: SystemFacts) -> list[Cell]:
    return [(system.id, None)] if system.scope == "P" else [(system.id, r) for r in p.revisions]


def recommend(
    p: ProjectFacts,
    systems: dict[int, SystemFacts],
    defaults: set[int],
    preds: dict[int, list[int]],
    rules: list[RuleFacts],
    today: date,
) -> dict[Cell, tuple[list[Reason], int | None]]:
    """Unregistered cells worth registering, with their reasons and alarm days left."""
    if p.closed:
        return {}
    out: dict[Cell, tuple[list[Reason], int | None]] = {}

    def add(cell: Cell, reason: Reason, left: int | None = None) -> None:
        if cell in p.registrations:
            return
        reasons, old = out.setdefault(cell, ([], None))
        reasons.append(reason)
        out[cell] = (reasons, left if left is not None else old)

    candidates = [s for s in systems.values() if s.eligible]
    for s in candidates:
        if s.id in defaults:
            for cell in _cells(p, s):
                add(cell, Reason("DEFAULT_SYSTEM"))
    for s in candidates:
        for cell in _cells(p, s):
            due = alarm_for(p, s, cell[1], rules, today)
            if due:
                code, left = due
                ms_date = today + timedelta(days=left)
                reason = Reason("ALARM_DUE", milestone=code, days_left=left, milestone_date=ms_date)
                add(cell, reason, left)

    def pred_registered(pred: int, cell: Cell) -> bool:
        if systems[pred].scope == "P":
            revs = [None]
        elif cell[1] is None:  # PR predecessor of a P System: any Revision
            revs = p.revisions
        else:
            revs = [cell[1]]
        return any(p.registrations.get((pred, r)) not in (None, "DEACTIVATED") for r in revs)

    for s in candidates:
        for cell in _cells(p, s):
            names = sorted(
                systems[pred].name
                for pred in preds.get(s.id, [])
                if pred in systems and pred_registered(pred, cell)
            )
            if names:
                add(cell, Reason("SUCCESSOR_OF_REGISTERED", predecessors=tuple(names)))
    # A registered P System whose PR predecessor is missing in a Revision (spec.md → PR 선행 →
    # P 후행). A DEACTIVATED predecessor is registered here; add() skips it.
    missing: dict[Cell, list[str]] = {}
    for succ, pred_ids in preds.items():
        s = systems.get(succ)
        if s is None or s.scope != "P":
            continue
        if p.registrations.get((succ, None)) in (None, "DONE", "DEACTIVATED"):
            continue
        for pred in pred_ids:
            if pred in systems and systems[pred].scope == "PR" and systems[pred].eligible:
                for r in p.revisions:
                    missing.setdefault((pred, r), []).append(s.name)
    for cell, names in missing.items():
        add(cell, Reason("PREDECESSOR_OF_REGISTERED", successors=tuple(sorted(names))))
    return out


def merge(recs: list[tuple[list[Reason], int | None]]) -> tuple[list[Reason], int | None]:
    """One System's recommendations over several Revisions: one reason per kind (the alarm with
    the fewest days left, the union of predecessors), the fewest days left."""
    by_kind: dict[str, Reason] = {}
    for reasons, _ in recs:
        for r in reasons:
            old = by_kind.get(r.kind)
            if old is None or (r.kind == "ALARM_DUE" and r.days_left < old.days_left):
                by_kind[r.kind] = r
            elif r.kind == "SUCCESSOR_OF_REGISTERED":
                names = tuple(sorted(set(old.predecessors) | set(r.predecessors)))
                by_kind[r.kind] = Reason(r.kind, predecessors=names)
            elif r.kind == "PREDECESSOR_OF_REGISTERED":
                names = tuple(sorted(set(old.successors) | set(r.successors)))
                by_kind[r.kind] = Reason(r.kind, successors=names)
    order = ["DEFAULT_SYSTEM", "ALARM_DUE", "SUCCESSOR_OF_REGISTERED", "PREDECESSOR_OF_REGISTERED"]
    lefts = [left for _, left in recs if left is not None]
    return [by_kind[k] for k in order if k in by_kind], min(lefts) if lefts else None


def close_suggested(pra_date: date | None, today: date) -> bool:
    """The Project's PRA Date has passed."""
    return pra_date is not None and pra_date < today
