"""S1 등록 현황 (GET /overview): Project or System view, the alert chips and counts
(spec.md → 등록 현황 페이지; ADR-0018 screen-level read)."""

from app import clock
from app.auth.adapter import CurrentUser
from app.engine.project_rules import display_name
from app.engine.system_group import in_group
from app.models.overview import (
    Alert,
    AlertTarget,
    Cell,
    Chip,
    Counts,
    OverviewOut,
    ProjectRowOut,
    SystemColumn,
    SystemCounts,
    SystemRowOut,
)
from app.repositories import projects
from app.services import recommendations
from app.services.recommendations import ProjectView, Recs, World


class _Project:
    """A Project as the viewer sees it, with its recommendations."""

    def __init__(self, world: World, view: ProjectView, shown: str, today):
        self.world, self.view, self.shown = world, view, shown
        self.recs: Recs = recommendations.for_project(world, view, today)
        self.today = today
        self.rev_names = {r.id: r.name for r in view.revisions}

    def cell(self, system_id: int, revision_id: int | None) -> Cell | None:
        key = (system_id, revision_id)
        b = self.view.regs.get(key)
        base = {"revision_id": revision_id, "revision_name": self.rev_names.get(revision_id)}
        if b is not None:
            left = recommendations.incomplete_days_left(self.world, self.view, key, self.today)
            return Cell(
                **base,
                registration_id=b.id,
                status=b.status,
                missing_count=b.missing_count,
                days_left=left,
            )
        if key in self.recs:
            reasons, left = self.recs[key]
            return Cell(
                **base,
                registration_id=None,
                status=None,
                days_left=left,
                recommend=recommendations.reasons_out(reasons),
            )
        return None

    def cells(self, system_id: int) -> list[Cell]:
        revs = [None] if self.world.systems[system_id].scope == "P" else self.rev_names
        return [c for r in revs if (c := self.cell(system_id, r)) is not None]

    def label(self, system_id: int, revision_id: int | None) -> str:
        rev = self.rev_names.get(revision_id)
        where = f"{self.shown}/{rev}" if rev else self.shown
        return f"{where} · {self.world.systems[system_id].system_name}"


def _alerts(targets: list[_Project]) -> list[Alert]:
    due, incomplete = [], []
    for p in targets:
        pid = p.view.project.id
        for (sid, rid), (_, left) in p.recs.items():
            if left is not None:
                due.append(
                    Alert(
                        kind="DUE_SOON",
                        project_id=pid,
                        revision_id=rid,
                        system_id=sid,
                        registration_id=None,
                        label=p.label(sid, rid),
                        missing_count=None,
                        days_left=left,
                        target=AlertTarget(screen="S4"),
                    )
                )
        for (sid, rid), b in p.view.regs.items():
            if b.status == "INCOMPLETE":
                incomplete.append(
                    Alert(
                        kind="INCOMPLETE",
                        project_id=pid,
                        revision_id=rid,
                        system_id=sid,
                        registration_id=b.id,
                        label=p.label(sid, rid),
                        missing_count=b.missing_count,
                        days_left=p.cell(sid, rid).days_left,
                        target=AlertTarget(screen="S5"),
                    )
                )
    due.sort(key=lambda a: (a.days_left, a.label))
    incomplete.sort(key=lambda a: (a.days_left is None, a.days_left or 0, a.label))
    return due + incomplete


def _matches(view: ProjectView, aliases: dict[str, str], q: str) -> bool:
    q = q.strip().upper()
    names = [view.project.code, view.project.name, view.project.plm_name or "", *aliases.values()]
    return not q or any(q in n.upper() for n in names)


def _project_row(p: _Project, system_id: int | None, shown: set[int]) -> ProjectRowOut:
    """Counts take only the cells of `shown` Systems (all of them, or the System Group's)."""
    statuses = [b.status for (sid, _), b in p.view.regs.items() if sid in shown]
    recs = [left for (sid, _), (_, left) in p.recs.items() if sid in shown]
    mtos = [r.mto for r in p.view.revisions if r.mto]
    return ProjectRowOut(
        project_id=p.view.project.id,
        code=p.view.project.code,
        display_name=p.shown,
        plm_name=p.view.project.plm_name,
        product_type=p.view.project.product_type,
        revision_count=len(p.view.revisions),
        latest_mto=max(mtos) if mtos else None,
        counts=Counts(
            registered=len(statuses),
            in_progress=statuses.count("IN_PROGRESS"),
            incomplete=statuses.count("INCOMPLETE"),
            due_soon=sum(1 for left in recs if left is not None),
            recommended=len(recs),
        ),
        system_column=SystemColumn(cells=p.cells(system_id)) if system_id else None,
    )


def _system_rows(world: World, visible: list[_Project], shown: set[int]) -> list[SystemRowOut]:
    out = []
    for s in sorted(world.systems.values(), key=lambda x: x.system_code):
        if s.id not in shown:
            continue
        chips = [
            Chip(**dict(c), project_id=p.view.project.id, display_name=p.shown)
            for p in visible
            for c in p.cells(s.id)
        ]
        if not chips:
            continue
        statuses = [c.status for c in chips]
        out.append(
            SystemRowOut(
                system_id=s.id,
                name=s.system_name,
                scope=s.scope,
                owner_names=[o.name for o in s.owners],
                counts=SystemCounts(
                    in_progress=statuses.count("IN_PROGRESS"),
                    incomplete=statuses.count("INCOMPLETE"),
                    done=statuses.count("DONE"),
                    deactivated=statuses.count("DEACTIVATED"),
                    due_soon=sum(1 for c in chips if c.status is None and c.days_left is not None),
                    recommended=sum(1 for c in chips if c.status is None),
                ),
                chips=chips,
            )
        )
    return out


def overview(
    conn,
    viewer: CurrentUser,
    view: str,
    team: str,
    status: str,
    system_id: int | None,
    q: str,
    system_group: str | None = None,
) -> OverviewOut:
    today = clock.today()
    world = recommendations.load_world(conn)
    teams = projects.all_teams(conn)
    aliases = projects.all_aliases(conn)
    all_projects = sorted(
        (
            _Project(
                world,
                v,
                display_name(v.project.name, aliases.get(v.project.id, {}), viewer.team_code),
                today,
            )
            for v in recommendations.load_projects(conn)
        ),
        key=lambda p: p.view.project.code,
    )

    def mine(p: _Project) -> bool:
        return viewer.team_code in teams.get(p.view.project.id, set())

    def ongoing(p: _Project) -> bool:
        return p.view.project.status == "ONGOING"

    def in_team(p: _Project) -> bool:
        return team == "all" or mine(p)

    visible = [
        p
        for p in all_projects
        if in_team(p)
        and (status == "all" or ongoing(p))
        and _matches(p.view, aliases.get(p.view.project.id, {}), q)
    ]
    alerts = _alerts([p for p in all_projects if in_team(p) and ongoing(p)])
    shown = {
        s.id
        for s in world.systems.values()
        if system_group is None or in_group(s.system_group, system_group)
    }
    if view == "system":
        return OverviewOut(alerts=alerts, system_rows=_system_rows(world, visible, shown))
    if system_group is not None:
        visible = [p for p in visible if any(p.cells(sid) for sid in shown)]
    if system_id is not None:
        visible = [p for p in visible if p.cells(system_id)]
    return OverviewOut(alerts=alerts, rows=[_project_row(p, system_id, shown) for p in visible])
