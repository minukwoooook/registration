"""/projects: create, edit, resync, code change, teams, aliases, search, delete, hub.

Any signed-in user may do these (ADR-0016); changes that need tracing keep history.
Exception: Related Teams and Team Aliases are edited by ADMIN only (spec.md → 사용자와 권한).
"""

import oracledb
from fastapi import APIRouter, Depends, Response

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser, current_user, require_admin
from app.db import get_conn
from app.engine.project_rules import ERP_FIELDS, locked_changes
from app.models.projects import (
    AliasesPut,
    CodePatch,
    HubOut,
    PlmNameOut,
    ProjectIn,
    ProjectOut,
    ProjectPatch,
    ProjectSummary,
    ResyncIn,
    TeamsPut,
)
from app.models.registrations import DeleteDryRun
from app.repositories import erp, lookups, project_attr_defs, projects
from app.repositories.projects import ProjectRow
from app.services import defaults, hub, registrations

router = APIRouter(prefix="/projects")

# Resync field → PROJECT column attribute.
_FIELD_ATTR = {
    "plmName": "plm_name",
    "productType": "product_type",
    "praDate": "pra_date",
}


def project_or_404(conn: oracledb.Connection, project_id: int) -> ProjectRow:
    p = projects.get(conn, project_id)
    if p is None:
        raise ApiError(404, "NOT_FOUND", "Project not found")
    return p


def check_teams(conn: oracledb.Connection, team_codes: list[str], field: str) -> None:
    unknown = lookups.unknown_teams(conn, team_codes)
    if unknown:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "Unknown team",
            [{"field": field, "reason": "UNKNOWN_TEAM", "detail": t} for t in unknown],
        )


def check_aliases(conn: oracledb.Connection, body: AliasesPut, field: str = "aliases") -> None:
    check_teams(conn, [a.team_code for a in body.aliases], field)


def _check_code_name_free(
    conn: oracledb.Connection, code: str, name: str, project_id: int | None
) -> None:
    """A code may repeat; the code + NickName pair may not (ADR-0044)."""
    existing = projects.id_by_code_and_name(conn, code, name)
    if existing is not None and existing != project_id:
        raise ApiError(
            409,
            "RULE_VIOLATION",
            "Another Project already uses this Project Code and NickName",
            [{"field": "code", "reason": "IN_USE", "detail": str(existing)}],
        )


def _checked_write(conn: oracledb.Connection, write, p, project_id: int | None):
    """Run the write; a unique index someone else filled meanwhile (ORA-00001 rolls back only
    the statement) becomes the same 409 as the check before it."""
    try:
        return write()
    except oracledb.IntegrityError:
        _check_code_name_free(conn, p.code, p.name, project_id)
        if p.plm_code:
            _check_plm_code_free(conn, p.plm_code, project_id)
        raise


def _check_plm_code_free(conn: oracledb.Connection, plm_code: str, project_id: int | None) -> None:
    """An ERP row is registered once (ADR-0027)."""
    existing = projects.id_by_plm_code(conn, plm_code)
    if existing is not None and existing != project_id:
        raise ApiError(
            409,
            "RULE_VIOLATION",
            "Another Project already uses this PLM Project Code",
            [{"field": "plmCode", "reason": "IN_USE", "detail": str(existing)}],
        )


def _check_locked(current: dict, new: dict, erp_values: dict | None) -> None:
    locked = locked_changes(current, new, erp_values)
    if locked:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "PLM values can't be changed",
            [{"field": f, "reason": "ERP_LOCKED", "detail": erp_values[f]} for f in locked],
        )


def _out(p: ProjectRow) -> ProjectOut:
    return ProjectOut(id=p.id, code=p.code, name=p.name, source=p.source, status=p.status)


@router.get("", response_model=list[ProjectSummary])
def search(
    q: str = "",
    registered: bool = False,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return [
        ProjectSummary(
            id=r[0], code=r[1], name=r[2], display_name=r[3], product_type=r[4], status=r[5]
        )
        for r in projects.search(conn, q.strip(), user.team_code, registered)
    ]


@router.get("/by-plm-name", response_model=PlmNameOut)
def by_plm_name(
    name: str,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    _: CurrentUser = Depends(current_user),
):
    """What `/projects/new?plmName=` opens (P9zh). A Project counts when its own PLM name matches
    or its ERP row's does (the company renamed the row and ours still has the old name)."""
    if not name.strip():
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "Name is empty",
            [{"field": "name", "reason": "REQUIRED"}],
        )
    rows = erp.by_plm_name(conn, name)
    linked = {r.registered_project_id for r in rows if r.registered_project_id is not None}
    ids = sorted(set(projects.ids_by_plm_name(conn, name)) | linked)
    return PlmNameOut(project_ids=ids, erp_rows=rows)


@router.post("", response_model=ProjectOut, status_code=201)
def create(
    body: ProjectIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    if body.source == "ERP":
        plm = {"plmCode": body.plm_code, "plmName": body.plm_name}
        missing = [f for f, v in plm.items() if not v]
        if missing:
            raise ApiError(
                400,
                "VALIDATION_FAILED",
                "Enter the PLM values",
                [{"field": f, "reason": "REQUIRED"} for f in missing],
            )
    values = hub.erp_values(conn, body.plm_code)
    if body.source == "ERP":
        if values is None:
            raise ApiError(
                400,
                "VALIDATION_FAILED",
                "This PLM Project Code isn't in PLM",
                [{"field": "plmCode", "reason": "NOT_IN_ERP", "detail": body.plm_code}],
            )
        _check_locked(values, body.model_dump(by_alias=True), values)
    elif values is not None:
        body.source = "ERP"  # typed in by hand, but it is a company Project (ADR-0027)
    _check_code_name_free(conn, body.code, body.name, None)
    if body.plm_code:
        _check_plm_code_free(conn, body.plm_code, None)
    project_id = _checked_write(
        conn, lambda: projects.insert(conn, body, user.user_id), body, None
    )  # Related Teams: ADMIN maps them later
    defaults.register_for_project(conn, project_id, user)
    return _out(project_or_404(conn, project_id))


@router.patch("/{project_id}", response_model=ProjectOut)
def update(
    project_id: int,
    body: ProjectPatch,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    p = project_or_404(conn, project_id)
    if p.source == "ERP":
        values = hub.erp_values(conn, p.plm_code)
        _check_locked(
            hub.compare_view(p), body.model_dump(exclude_unset=True, by_alias=True), values
        )
    changes = body.model_dump(exclude_unset=True)
    if "pra_date" in changes and changes["pra_date"] is None:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "Enter a PRA Date",
            [{"field": "praDate", "reason": "REQUIRED"}],
        )
    old_pra = p.pra_date
    attrs = changes.pop("attrs", None)
    if changes.get("plm_code") and changes["plm_code"] != p.plm_code:
        _check_plm_code_free(conn, changes["plm_code"], project_id)
    for field, value in changes.items():
        if field == "name" and value is None:
            continue
        setattr(p, field, value)
    if "name" in changes and changes["name"] is not None:
        _check_code_name_free(conn, p.code, p.name, project_id)
    if p.source == "LOCAL" and p.plm_code and erp.exists(conn, p.plm_code):
        p.source = "ERP"  # linked to a company row now; our values stay (ADR-0027)
    if attrs:
        known = {d.attr_key for d in project_attr_defs.list_all(conn)}
        unknown = [k for k in attrs if k not in known]
        if unknown:
            raise ApiError(
                400,
                "VALIDATION_FAILED",
                "Unknown extra attribute",
                [{"field": "attrs", "reason": "UNKNOWN_ATTR", "detail": k} for k in unknown],
            )
        projects.set_attrs(conn, project_id, attrs, user.user_id)
    _checked_write(conn, lambda: projects.update(conn, p, user.user_id), p, project_id)
    _recompute_if_pra_changed(conn, p, old_pra, user)
    return _out(p)


def _recompute_if_pra_changed(conn, p: ProjectRow, old_pra, user: CurrentUser) -> None:
    """The PRA Date is the default support end of every Registration of the Project."""
    if p.pra_date != old_pra:
        registrations.recompute_for_project(conn, p.id, "PRA_CHANGE", user.user_id)


@router.post("/{project_id}/resync", response_model=ProjectOut)
def resync(
    project_id: int,
    body: ResyncIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    p = project_or_404(conn, project_id)
    bad = [f for f in body.fields if f not in ERP_FIELDS]
    if bad:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "This field can't be resynced",
            [{"field": "fields", "reason": "UNKNOWN_FIELD", "detail": f} for f in bad],
        )
    values = hub.erp_values(conn, p.plm_code)
    if values is None:
        raise ApiError(409, "RULE_VIOLATION", "This Project's PLM code isn't in PLM")
    old_pra = p.pra_date
    for f in body.fields:
        if f == "praDate" and values[f] is None:
            continue  # the PRA Date is required; an empty ERP value is not a difference
        setattr(p, _FIELD_ATTR[f], values[f])
    projects.update(conn, p, user.user_id)
    _recompute_if_pra_changed(conn, p, old_pra, user)
    return _out(p)


@router.patch("/{project_id}/code", response_model=ProjectOut)
def change_code(
    project_id: int,
    body: CodePatch,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    p = project_or_404(conn, project_id)
    name = body.name if body.name is not None else p.name
    if body.code == p.code and name == p.name:
        return _out(p)
    _check_code_name_free(conn, body.code, name, project_id)
    old_code = p.code
    p.code = body.code  # the source stays: ERP-ness is the PLM code (ADR-0027)
    p.name = name
    _checked_write(conn, lambda: projects.update(conn, p, user.user_id), p, project_id)
    if body.code != old_code:
        projects.record_code_change(conn, project_id, old_code, body.code, user.user_id)
    return _out(p)


@router.put("/{project_id}/teams", response_model=ProjectOut)
def put_teams(
    project_id: int,
    body: TeamsPut,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(require_admin),
):
    p = project_or_404(conn, project_id)
    check_teams(conn, body.team_codes, "teamCodes")
    projects.set_teams(conn, project_id, body.team_codes, user.user_id)
    return _out(p)


@router.put("/{project_id}/aliases", response_model=ProjectOut)
def put_aliases(
    project_id: int,
    body: AliasesPut,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(require_admin),
):
    p = project_or_404(conn, project_id)
    check_aliases(conn, body)
    projects.set_aliases(conn, project_id, body.aliases, user.user_id)
    return _out(p)


@router.delete("/{project_id}", response_model=DeleteDryRun | None)
def delete(
    project_id: int,
    dryRun: bool = False,  # noqa: N803 (query parameter name)
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    """Deletes the Project with its Registrations, only if the requester may delete them all."""
    project_or_404(conn, project_id)
    plan = registrations.dry_run(conn, "g.PROJECT_ID = :p", user, p=project_id)
    if dryRun:
        return plan
    registrations.delete_with(conn, plan, user.user_id)
    projects.delete(conn, project_id)
    return Response(status_code=204)


@router.get("/{project_id}/hub", response_model=HubOut)
def get_hub(
    project_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    return hub.hub(conn, project_id, user.team_code)
