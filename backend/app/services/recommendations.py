"""Facts for recommendations and alarms, gathered in bulk, and the per-Project results
(app.engine.recommend decides). Used by the hub, the System candidates, the overview and the
milestone-alarm job (spec.md → 추천, Milestone 알람)."""

from dataclasses import dataclass
from datetime import date

from app.engine.project_rules import normalize_revision
from app.engine.recommend import (
    Cell,
    ProjectFacts,
    Reason,
    RuleFacts,
    SystemFacts,
    alarm_for,
    recommend,
)
from app.models.recommendations import ReasonOut
from app.models.systems import SystemOut
from app.repositories import alarms, defaults, erp, predecessors, projects, revisions, systems
from app.repositories import registrations as regs
from app.repositories.alarms import RuleRow
from app.repositories.projects import ProjectRow
from app.repositories.registrations import Brief
from app.repositories.revisions import RevisionRow


@dataclass
class World:
    """What every Project's recommendations share."""

    systems: dict[int, SystemOut]
    facts: dict[int, SystemFacts]
    preds: dict[int, list[int]]
    defaults: dict[str, set[int]]  # Product Type -> System ids
    rules: list[RuleRow]

    def rules_for(self, product_type: str | None) -> list[RuleFacts]:
        return [
            RuleFacts(r.id, r.system_id, r.milestone, r.days)
            for r in self.rules
            if r.product_type == product_type
        ]


def load_world(conn) -> World:
    all_systems = {s.id: s for s in systems.list_all(conn)}
    preds: dict[int, list[int]] = {}
    for succ, pred in predecessors.edges(conn):
        preds.setdefault(succ, []).append(pred)
    return World(
        systems=all_systems,
        facts={
            s.id: SystemFacts(s.id, s.system_name, s.scope, s.latest_version_id is not None, s.use)
            for s in all_systems.values()
        },
        preds=preds,
        defaults=defaults.by_product_type(conn),
        rules=alarms.list_all(conn),
    )


@dataclass
class ProjectView:
    project: ProjectRow
    revisions: list[RevisionRow]
    regs: dict[Cell, Brief]
    facts: ProjectFacts


def load_projects(conn, project_id: int | None = None) -> list[ProjectView]:
    """One Project, or every Project, with its Revisions, Registrations and ERP milestones."""
    rows = [projects.get(conn, project_id)] if project_id else projects.list_all(conn)
    by_id = {p.id: p for p in rows if p is not None}
    revs: dict[int, list[RevisionRow]] = {pid: [] for pid in by_id}
    for r in revisions.list_for(conn, project_id) if project_id else revisions.list_all(conn):
        revs.setdefault(r.project_id, []).append(r)
    cells: dict[int, dict[Cell, Brief]] = {pid: {} for pid in by_id}
    for b in regs.briefs(conn, project_id):
        cells.setdefault(b.project_id, {})[(b.system_id, b.revision_id)] = b
    ms: dict[int, dict[int, dict[str, date]]] = {pid: {} for pid in by_id}
    rev_ids = {(r.project_id, r.name): r.id for rs in revs.values() for r in rs}
    for pid, erp_name, code, when in erp.milestones_of_projects(conn, project_id):
        rid = rev_ids.get((pid, normalize_revision(erp_name)))
        if pid in ms and rid is not None:
            ms[pid].setdefault(rid, {})[code] = when
    return [
        ProjectView(
            project=p,
            revisions=revs[p.id],
            regs=cells[p.id],
            facts=ProjectFacts(
                product_type=p.product_type,
                closed=p.status == "CLOSED",
                revisions=[r.id for r in revs[p.id]],
                registrations={c: b.status for c, b in cells[p.id].items()},
                milestones=ms[p.id],
            ),
        )
        for p in by_id.values()
    ]


Recs = dict[Cell, tuple[list[Reason], int | None]]


def for_project(world: World, view: ProjectView, today: date) -> Recs:
    return recommend(
        view.facts,
        world.facts,
        world.defaults.get(view.project.product_type or "", set()),
        world.preds,
        world.rules_for(view.project.product_type),
        today,
    )


def incomplete_days_left(world: World, view: ProjectView, cell: Cell, today: date) -> int | None:
    """Days left of a due alarm of an INCOMPLETE Registration (open Project, usable System)."""
    b = view.regs.get(cell)
    s = world.facts.get(cell[0])
    if b is None or b.status != "INCOMPLETE" or view.facts.closed or s is None or not s.eligible:
        return None
    due = alarm_for(view.facts, s, cell[1], world.rules_for(view.project.product_type), today)
    return due[1] if due else None


def reasons_out(reasons: list[Reason]) -> list[ReasonOut]:
    return [
        ReasonOut(
            kind=r.kind,
            milestone=r.milestone,
            milestone_date=r.milestone_date,
            days_left=r.days_left,
            predecessors=list(r.predecessors),
            successors=list(r.successors),
        )
        for r in reasons
    ]
