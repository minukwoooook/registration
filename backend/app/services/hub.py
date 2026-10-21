"""Screen queries for Projects: the S3 hub and ERP Revision candidates (ADR-0018)."""

from datetime import date

import oracledb

from app import clock
from app.api.errors import ApiError
from app.engine.project_rules import display_name, erp_diff, normalize_revision
from app.engine.recommend import close_suggested, merge
from app.models.projects import (
    ErpDiff,
    HubOut,
    Milestone,
    ProjectCard,
    RevisionCandidate,
    RevisionOut,
)
from app.models.registrations import (
    CandidatePredecessor,
    HubCell,
    HubCommonSystem,
    HubMatrixRow,
    PredRevision,
    SystemCandidate,
)
from app.repositories import erp, projects, revisions
from app.repositories.projects import ProjectRow
from app.services import recommendations, registrations
from app.services.predecessors import unavailable_reason


def compare_view(p: ProjectRow) -> dict:
    return {
        "plmCode": p.plm_code,
        "plmName": p.plm_name,
        "productType": p.product_type,
        "plmProjectCode": p.plm_project_code,
        "praDate": p.pra_date,
    }


def erp_values(conn: oracledb.Connection, plm_code: str | None) -> dict | None:
    """Compared values of the ERP row linked by our PLM code (ADR-0025)."""
    e = erp.get_by_plm(conn, plm_code)
    if e is None:
        return None
    return {
        "plmCode": e.plm_code,
        "plmName": e.plm_name,
        "productType": e.product_type,
        "plmProjectCode": e.plm_project_code,
        "praDate": e.pra_date,
    }


def _text(d: dict) -> dict:
    """ErpDiff carries text: a PRA Date difference goes out as 'YYYY-MM-DD'."""
    return {k: v.isoformat() if isinstance(v, date) else v for k, v in d.items()}


def milestones_by_revision(conn: oracledb.Connection, code: str) -> dict[str, list]:
    """Normalized Revision name → (ERP name, milestones). ERP names are normalized too."""
    out: dict[str, list] = {}
    for erp_name, ms_code, ms_date in erp.milestones(conn, code):
        entry = out.setdefault(normalize_revision(erp_name), [erp_name, []])
        entry[1].append(Milestone(code=ms_code, date=ms_date))
    return out


def hub(conn: oracledb.Connection, project_id: int, viewer_team: str | None) -> HubOut:
    p = projects.get(conn, project_id)
    if p is None:
        raise ApiError(404, "NOT_FOUND", "Project가 없습니다")
    aliases = projects.aliases(conn, project_id)
    values = erp_values(conn, p.plm_code) if p.source == "ERP" else None
    diff = erp_diff(compare_view(p), values)
    card = ProjectCard(
        id=p.id,
        code=p.code,
        name=p.name,
        display_name=display_name(p.name, {a.team_code: a.alias for a in aliases}, viewer_team),
        product_type=p.product_type,
        plm_code=p.plm_code,
        plm_name=p.plm_name,
        plm_project_code=p.plm_project_code,
        pra_date=p.pra_date,
        source=p.source,
        status=p.status,
        erp_diff=[ErpDiff(**_text(d)) for d in diff],
        erp_row_missing=p.source == "ERP" and values is None,
        teams=projects.teams(conn, project_id),
        aliases=aliases,
        attrs=projects.attrs(conn, project_id),
    )
    ms = milestones_by_revision(conn, p.code)
    revs = [
        RevisionOut(id=r.id, name=r.name, milestones=ms.get(r.name, [None, []])[1])
        for r in revisions.list_for(conn, project_id)
    ]
    today = clock.today()
    card.close_suggested = p.status == "ONGOING" and close_suggested(p.pra_date, today)
    common, matrix, only = _cells(conn, project_id, today)
    return HubOut(
        project=card,
        revisions=revs,
        common_systems=common,
        revision_matrix=matrix,
        recommended_only=only,
    )


def _cells(conn: oracledb.Connection, project_id: int, today):
    """P Systems as chips; PR Systems as a System x Revision matrix (registered somewhere) or in
    the recommended-only block. Only registered and recommended cells (spec.md → Project 허브)."""
    world = recommendations.load_world(conn)
    view = recommendations.load_projects(conn, project_id)[0]
    recs = recommendations.for_project(world, view, today)
    defaults = world.defaults.get(view.project.product_type or "", set())

    def cell(system_id: int, revision_id: int | None) -> HubCell | None:
        key = (system_id, revision_id)
        b = view.regs.get(key)
        if b is not None:
            return HubCell(
                registration_id=b.id,
                status=b.status,
                missing_count=b.missing_count,
                days_left=recommendations.incomplete_days_left(world, view, key, today),
            )
        if key in recs:
            reasons, left = recs[key]
            return HubCell(
                registration_id=None,
                recommend=recommendations.reasons_out(reasons),
                days_left=left,
            )
        return None

    common: list[HubCommonSystem] = []
    matrix: list[HubMatrixRow] = []
    only: list[HubMatrixRow] = []
    for s in sorted(world.systems.values(), key=lambda x: x.system_code):
        if s.scope == "P":
            c = cell(s.id, None)
            if c is not None:
                common.append(
                    HubCommonSystem(
                        system_id=s.id,
                        name=s.system_name,
                        group=s.system_group,
                        description=s.description,
                        **dict(c),
                    )
                )
            continue
        cells = {str(r.id): c for r in view.revisions if (c := cell(s.id, r.id)) is not None}
        if not cells:
            continue
        pred_systems = sorted(
            (world.systems[x] for x in world.preds.get(s.id, [])), key=lambda x: x.system_code
        )
        row = HubMatrixRow(
            system_id=s.id,
            name=s.system_name,
            group=s.system_group,
            description=s.description,
            predecessors=[x.system_name for x in pred_systems],
            default_system=s.id in defaults,
            cells=cells,
        )
        registered = any(c.registration_id is not None for c in cells.values())
        (matrix if registered else only).append(row)
    return common, matrix, only


def system_candidates(
    conn: oracledb.Connection, project_id: int, revision_id: int | None, viewer: str
) -> list[SystemCandidate]:
    """S4: published Systems (in use, or already registered here). Without a Revision, a PR
    System's recommendations merge those of every Revision."""
    world = recommendations.load_world(conn)
    view = recommendations.load_projects(conn, project_id)[0]
    today = clock.today()
    recs = recommendations.for_project(world, view, today)

    def rev_of(system_id: int) -> int | None:
        return None if world.systems[system_id].scope == "P" else revision_id

    off = registrations.deactivations(conn, [(b.id, b.status) for b in view.regs.values()])
    out = []
    for s in world.systems.values():
        key = (s.id, rev_of(s.id))
        b = view.regs.get(key)
        if s.latest_version_no is None or (not s.use and b is None):
            continue
        if s.scope == "PR" and revision_id is None:
            reasons, left = merge([v for (sid, _), v in recs.items() if sid == s.id])
        else:
            reasons, left = recs.get(key, ([], None))
        if b is not None:
            left = recommendations.incomplete_days_left(world, view, key, today)
        preds = []
        for p in sorted(world.preds.get(s.id, []), key=lambda x: world.systems[x].system_code):
            ps = world.systems[p]
            pr_to_p = s.scope == "P" and ps.scope == "PR"  # spec.md → PR 선행 → P 후행
            pb = None if pr_to_p else view.regs.get((p, rev_of(p)))
            per_rev = None
            if pr_to_p:
                per_rev = [
                    PredRevision(
                        revision_id=r.id,
                        revision_name=r.name,
                        registration_id=rb.id if rb else None,
                        status=rb.status if rb else None,
                    )
                    for r in view.revisions
                    for rb in [view.regs.get((p, r.id))]
                ]
            reason = unavailable_reason(ps.latest_version_no is not None, ps.use)
            preds.append(
                CandidatePredecessor(
                    system_id=p,
                    name=ps.system_name,
                    description=ps.description,
                    scope=ps.scope,
                    available=reason is None,
                    unavailable_reason=reason,
                    registration_id=pb.id if pb else None,
                    status=pb.status if pb else None,
                    missing_count=pb.missing_count if pb else None,
                    revisions=per_rev,
                )
            )
        out.append(
            SystemCandidate(
                system_id=s.id,
                code=s.system_code,
                name=s.system_name,
                description=s.description,
                scope=s.scope,
                group=s.system_group,
                owner_names=[o.name for o in s.owners],
                registration_id=b.id if b else None,
                status=b.status if b else None,
                deactivated_by=off[b.id][0] if b and b.id in off else None,
                deactivated_at=off[b.id][1] if b and b.id in off else None,
                mine=any(o.user_id == viewer for o in s.owners),
                recommend=recommendations.reasons_out(reasons),
                days_left=left,
                predecessors=preds,
            )
        )
    return out


def revision_candidates(conn: oracledb.Connection, code: str) -> list[RevisionCandidate]:
    project_id = projects.id_by_code(conn, code)
    added = {r.name for r in revisions.list_for(conn, project_id)} if project_id else set()
    return [
        RevisionCandidate(name=name, erp_name=erp_name, added=name in added, milestones=ms)
        for name, (erp_name, ms) in milestones_by_revision(conn, code).items()
    ]
