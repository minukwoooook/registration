"""Screen queries for Projects: the S3 hub and ERP Revision candidates (ADR-0018)."""

import oracledb

from app.api.errors import ApiError
from app.engine.project_rules import display_name, erp_diff, normalize_revision
from app.models.projects import (
    ErpDiff,
    HubOut,
    Milestone,
    ProjectCard,
    RevisionCandidate,
    RevisionOut,
)
from app.models.registrations import HubCell, HubCommonSystem, HubMatrixRow
from app.repositories import erp, projects, registrations, revisions
from app.repositories.projects import ProjectRow


def _compare_view(p: ProjectRow) -> dict:
    return {
        "projectName": p.name,
        "plmCode": p.plm_code,
        "plmName": p.plm_name,
        "productType": p.product_type,
        "boiCode": p.boi_code,
    }


def erp_values(conn: oracledb.Connection, code: str) -> dict | None:
    e = erp.get(conn, code)
    if e is None:
        return None
    return {
        "projectName": e.name,
        "plmCode": e.plm_code,
        "plmName": e.plm_name,
        "productType": e.product_type,
        "boiCode": e.boi_code,
    }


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
    diff = erp_diff(_compare_view(p), erp_values(conn, p.code)) if p.source == "ERP" else []
    card = ProjectCard(
        id=p.id,
        code=p.code,
        name=p.name,
        display_name=display_name(p.name, {a.team_code: a.alias for a in aliases}, viewer_team),
        product_type=p.product_type,
        plm_code=p.plm_code,
        plm_name=p.plm_name,
        boi_code=p.boi_code,
        source=p.source,
        status=p.status,
        erp_diff=[ErpDiff(**d) for d in diff],
        teams=projects.teams(conn, project_id),
        aliases=aliases,
        attrs=projects.attrs(conn, project_id),
    )
    ms = milestones_by_revision(conn, p.code)
    revs = [
        RevisionOut(id=r.id, name=r.name, mto=r.mto, milestones=ms.get(r.name, [None, []])[1])
        for r in revisions.list_for(conn, project_id)
    ]
    common, matrix = _registration_cells(conn, project_id)
    return HubOut(project=card, revisions=revs, common_systems=common, revision_matrix=matrix)


def _registration_cells(conn: oracledb.Connection, project_id: int):
    """P Registrations as chips; PR Registrations as a System x Revision matrix.
    Recommended but unregistered Systems join them in P7."""
    common: list[HubCommonSystem] = []
    rows: dict[int, HubMatrixRow] = {}
    for reg_id, system_id, name, scope, revision_id, _, status, missing in registrations.summaries(
        conn, "g.PROJECT_ID = :p", p=project_id
    ):
        cell = {"registration_id": reg_id, "status": status, "missing_count": missing}
        if scope == "P":
            common.append(HubCommonSystem(system_id=system_id, name=name, **cell))
        else:
            row = rows.setdefault(system_id, HubMatrixRow(system_id=system_id, name=name, cells={}))
            row.cells[str(revision_id)] = HubCell(**cell)
    return common, list(rows.values())


def revision_candidates(conn: oracledb.Connection, code: str) -> list[RevisionCandidate]:
    project_id = projects.id_by_code(conn, code)
    added = {r.name for r in revisions.list_for(conn, project_id)} if project_id else set()
    return [
        RevisionCandidate(name=name, erp_name=erp_name, added=name in added, milestones=ms)
        for name, (erp_name, ms) in milestones_by_revision(conn, code).items()
    ]
