"""S6 히트맵 (GET /health/heatmap): each Registration's state from its status and latest
Health Check, cells by priority, Project or Revision rows (spec.md → 시스템 현황 페이지;
ADR-0018 screen-level read)."""

from app.auth.adapter import CurrentUser
from app.engine.health import PRIORITY, cell_state, worst
from app.engine.project_rules import display_name
from app.engine.system_group import in_group
from app.models.health import (
    HeatmapCell,
    HeatmapColumn,
    HeatmapDetail,
    HeatmapOut,
    HeatmapRow,
    ProjectOption,
)
from app.repositories import health, projects, revisions, systems
from app.repositories import registrations as regs


def _detail(b, rev_names: dict, checked: bool, latest) -> HeatmapDetail:
    h = latest.get(b.id) if checked else None
    return HeatmapDetail(
        registration_id=b.id,
        revision_name=rev_names.get(b.revision_id),
        state=cell_state(b.status, checked, h.status if h else None),
        message=h.message if h else None,
        streak=h.fail_count if h else 0,
        checked_at=h.checked_at if h else None,
        no_check=not checked,
    )


def _cell(details: list[HeatmapDetail]) -> HeatmapCell:
    return HeatmapCell(state=worst([d.state for d in details]), detail=details)


def heatmap(
    conn,
    viewer: CurrentUser,
    view: str,
    team: str,
    status: str,
    state: str | None,
    project_ids: set[int],
    system_ids: set[int],
    system_group: str | None = None,
) -> HeatmapOut:
    all_systems = {
        s.id: s
        for s in systems.list_all(conn)
        if (not system_ids or s.id in system_ids)
        and (system_group is None or in_group(s.system_group, system_group))
    }
    teams = projects.all_teams(conn)
    aliases = projects.all_aliases(conn)
    offered = [
        p
        for p in projects.list_all(conn)
        if (team == "all" or viewer.team_code in teams.get(p.id, set()))
        and (status == "all" or p.status == "ONGOING")
    ]

    def name(p) -> str:
        return display_name(p.name, aliases.get(p.id, {}), viewer.team_code)

    shown = [p for p in offered if not project_ids or p.id in project_ids]
    revs: dict[int, list] = {}
    for r in revisions.list_all(conn):
        revs.setdefault(r.project_id, []).append(r)
    rev_names = {r.id: r.name for rs in revs.values() for r in rs}
    latest = health.latest_all(conn)
    by_project: dict[int, list] = {}
    for b in regs.briefs(conn):
        if b.system_id in all_systems:
            by_project.setdefault(b.project_id, []).append(b)

    summary = dict.fromkeys(PRIORITY, 0)
    rows: list[HeatmapRow] = []
    for p in shown:
        details: dict[tuple[int, int | None], HeatmapDetail] = {}
        for b in by_project.get(p.id, []):
            d = _detail(b, rev_names, all_systems[b.system_id].health_check, latest)
            details[(b.system_id, b.revision_id)] = d
            summary[d.state] += 1
        base = {
            "project_id": p.id,
            "display_name": name(p),
            "product_type": p.product_type,
        }
        order = {r.id: i for i, r in enumerate(revs.get(p.id, []))}
        if view == "project":
            by_system: dict[int, list[HeatmapDetail]] = {}
            for (sid, _), d in sorted(details.items(), key=lambda kv: order.get(kv[0][1], -1)):
                by_system.setdefault(sid, []).append(d)
            cells = {str(s): _cell(ds) for s, ds in by_system.items()}
            rows.append(HeatmapRow(**base, cells=cells))
            continue
        # Revision view: a PR cell in its Revision's row, a P cell in the Project's first row.
        for i, r in enumerate(revs.get(p.id) or [None]):
            rid = r.id if r else None
            cells = {
                str(sid): _cell([d])
                for (sid, drid), d in details.items()
                if (drid is not None and drid == rid) or (drid is None and i == 0)
            }
            rows.append(
                HeatmapRow(
                    **base, revision_id=rid, revision_name=r.name if r else None, cells=cells
                )
            )

    if system_group is not None or system_ids:  # rows without a cell of the chosen Systems go
        rows = [row for row in rows if row.cells]
    if state:
        for row in rows:
            row.cells = {k: c for k, c in row.cells.items() if c.state == state}
        rows = [row for row in rows if row.cells]
    used = {int(k) for row in rows for k in row.cells}
    columns = [
        HeatmapColumn(system_id=s.id, name=s.system_name, scope=s.scope)
        for s in sorted(all_systems.values(), key=lambda x: x.system_code)
        if s.id in used
    ]
    times = [
        d.checked_at for row in rows for c in row.cells.values() for d in c.detail if d.checked_at
    ]
    return HeatmapOut(
        summary=summary,
        columns=columns,
        rows=rows,
        checked_at=max(times, default=None),
        project_options=[ProjectOption(project_id=p.id, display_name=name(p)) for p in offered],
    )
