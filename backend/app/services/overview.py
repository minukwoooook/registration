"""S1 Project System 현황 (GET /overview): Project or System view, each row's 남은 일 and counts
(spec.md → Project System 현황 페이지; ADR-0018 screen-level read, ADR-0038)."""

from app import clock
from app.auth.adapter import CurrentUser
from app.engine.project_rules import display_name
from app.engine.system_group import in_group
from app.models.overview import (
    Cell,
    Chip,
    Counts,
    OverviewOut,
    ProjectRowOut,
    RevisionRef,
    SystemCounts,
    SystemRowOut,
    Task,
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
        """The Registration, or an unregistered 추가 필요 cell; None otherwise (a Default System
        alone is not shown in S1)."""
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
        if key in self.recs and _needs_add(*self.recs[key]):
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


def _needs_add(reasons, left: int | None) -> bool:
    """추가 필요 (spec.md → Project System 현황 페이지): the alarm is due (only ALARM_DUE carries
    `left`) or a registered successor misses this predecessor."""
    return left is not None or any(r.kind == "PREDECESSOR_OF_REGISTERED" for r in reasons)


def _tasks(p: _Project, shown: set[int]) -> list[Task]:
    """The 남은 일 of `shown` Systems: dated ones by days left, then the rest by name."""
    out = []
    for (sid, rid), b in p.view.regs.items():
        if sid in shown and b.status == "INCOMPLETE":
            c = p.cell(sid, rid)
            out.append(_task(p, "INCOMPLETE", sid, c, b.missing_count, []))
    for (sid, rid), (reasons, left) in p.recs.items():
        if sid in shown and _needs_add(reasons, left):
            c = p.cell(sid, rid)
            out.append(_task(p, "ADD_NEEDED", sid, c, None, c.recommend or []))
    return sorted(
        out,
        key=lambda t: (
            t.days_left is None,
            t.days_left or 0,
            t.system_name,
            t.revision_name or "",
        ),
    )


def _task(p: _Project, kind: str, system_id: int, c: Cell, missing, recommend) -> Task:
    return Task(
        kind=kind,
        system_id=system_id,
        system_name=p.world.systems[system_id].system_name,
        revision_id=c.revision_id,
        revision_name=c.revision_name,
        registration_id=c.registration_id,
        missing_count=missing,
        days_left=c.days_left,
        recommend=recommend,
    )


def _matches(view: ProjectView, aliases: dict[str, str], q: str) -> bool:
    q = q.strip().upper()
    names = [view.project.code, view.project.name, view.project.plm_name or "", *aliases.values()]
    return not q or any(q in n.upper() for n in names)


def _project_row(p: _Project, shown: set[int]) -> ProjectRowOut:
    """Counts and tasks take only the cells of `shown` Systems (the System range)."""
    statuses = [b.status for (sid, _), b in p.view.regs.items() if sid in shown]
    recs = [rec for (sid, _), rec in p.recs.items() if sid in shown]
    return ProjectRowOut(
        project_id=p.view.project.id,
        code=p.view.project.code,
        display_name=p.shown,
        plm_name=p.view.project.plm_name,
        product_type=p.view.project.product_type,
        status=p.view.project.status,
        revision_count=len(p.view.revisions),
        pra_date=p.view.project.pra_date,
        revisions=[RevisionRef(revision_id=r.id, name=r.name) for r in p.view.revisions],
        counts=Counts(
            registered=len(statuses),
            in_progress=statuses.count("IN_PROGRESS"),
            incomplete=statuses.count("INCOMPLETE"),
            add_needed=sum(1 for reasons, left in recs if _needs_add(reasons, left)),
        ),
        tasks=_tasks(p, shown),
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
                    add_needed=sum(1 for c in chips if c.status is None),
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
    shown = {
        s.id
        for s in world.systems.values()
        if system_group is None or in_group(s.system_group, system_group)
    }
    if view == "system":
        return OverviewOut(system_rows=_system_rows(world, visible, shown))
    if system_id is not None:
        shown &= {system_id}
    if system_group is not None or system_id is not None:
        visible = [p for p in visible if any(p.cells(sid) for sid in shown)]
    return OverviewOut(rows=[_project_row(p, shown) for p in visible])
