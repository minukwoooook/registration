"""/projects: create, edit, resync, code change, teams, aliases, search, delete, hub.

Any signed-in user may do these (ADR-0016); changes that need tracing keep history.
Exception: Related Teams and Team Aliases are edited by ADMIN only (spec.md → 사용자와 권한).
"""

import oracledb
from fastapi import APIRouter, Depends, Response

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser, current_user, require_admin
from app.db import get_conn
from app.engine.project_rules import ERP_FIELDS
from app.models.projects import (
    AliasesPut,
    CodePatch,
    HubOut,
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
    "projectName": "name",
    "plmName": "plm_name",
    "productType": "product_type",
    "plmProjectCode": "plm_project_code",
}


def project_or_404(conn: oracledb.Connection, project_id: int) -> ProjectRow:
    p = projects.get(conn, project_id)
    if p is None:
        raise ApiError(404, "NOT_FOUND", "Project가 없습니다")
    return p


def check_teams(conn: oracledb.Connection, team_codes: list[str], field: str) -> None:
    unknown = lookups.unknown_teams(conn, team_codes)
    if unknown:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "없는 팀입니다",
            [{"field": field, "reason": "UNKNOWN_TEAM", "detail": t} for t in unknown],
        )


def check_aliases(conn: oracledb.Connection, body: AliasesPut, field: str = "aliases") -> None:
    check_teams(conn, [a.team_code for a in body.aliases], field)


def _code_in_use(existing_id: int) -> ApiError:
    return ApiError(
        409,
        "RULE_VIOLATION",
        "이미 다른 Project가 쓰는 코드입니다",
        [{"field": "code", "reason": "IN_USE", "detail": str(existing_id)}],
    )


def _out(p: ProjectRow) -> ProjectOut:
    return ProjectOut(id=p.id, code=p.code, name=p.name, source=p.source, status=p.status)


@router.get("", response_model=list[ProjectSummary])
def search(
    q: str = "",
    registered: bool = False,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    return [
        ProjectSummary(
            id=r[0], code=r[1], name=r[2], display_name=r[3], product_type=r[4], status=r[5]
        )
        for r in projects.search(conn, q.strip(), user.team_code, registered)
    ]


@router.post("", response_model=ProjectOut, status_code=201)
def create(
    body: ProjectIn,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    if body.source == "ERP" and not erp.exists(conn, body.code):
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "전사에 없는 Project Code입니다",
            [{"field": "code", "reason": "NOT_IN_ERP", "detail": body.code}],
        )
    existing = projects.id_by_code(conn, body.code)
    if existing is not None:
        raise _code_in_use(existing)
    project_id = projects.insert(conn, body, user.user_id)  # Related Teams: ADMIN maps them later
    defaults.register_for_project(conn, project_id, user)
    return _out(project_or_404(conn, project_id))


@router.patch("/{project_id}", response_model=ProjectOut)
def update(
    project_id: int,
    body: ProjectPatch,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    p = project_or_404(conn, project_id)
    changes = body.model_dump(exclude_unset=True)
    attrs = changes.pop("attrs", None)
    for field, value in changes.items():
        if field == "name" and value is None:
            continue
        setattr(p, field, value)
    if attrs:
        known = {d.attr_key for d in project_attr_defs.list_all(conn)}
        unknown = [k for k in attrs if k not in known]
        if unknown:
            raise ApiError(
                400,
                "VALIDATION_FAILED",
                "없는 확장 속성입니다",
                [{"field": "attrs", "reason": "UNKNOWN_ATTR", "detail": k} for k in unknown],
            )
        projects.set_attrs(conn, project_id, attrs, user.user_id)
    projects.update(conn, p, user.user_id)
    return _out(p)


@router.post("/{project_id}/resync", response_model=ProjectOut)
def resync(
    project_id: int,
    body: ResyncIn,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    p = project_or_404(conn, project_id)
    bad = [f for f in body.fields if f not in ERP_FIELDS]
    if bad:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "재동기화할 수 없는 필드입니다",
            [{"field": "fields", "reason": "UNKNOWN_FIELD", "detail": f} for f in bad],
        )
    values = hub.erp_values(conn, p.plm_code)
    if values is None:
        raise ApiError(409, "RULE_VIOLATION", "전사에서 이 Project의 PLM 코드를 찾을 수 없습니다")
    if "projectName" in body.fields and values["projectName"] is None:
        raise ApiError(409, "RULE_VIOLATION", "전사 Project 이름이 비어 있어 가져올 수 없습니다")
    for f in body.fields:
        setattr(p, _FIELD_ATTR[f], values[f])
    projects.update(conn, p, user.user_id)
    return _out(p)


@router.patch("/{project_id}/code", response_model=ProjectOut)
def change_code(
    project_id: int,
    body: CodePatch,
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    p = project_or_404(conn, project_id)
    if body.code == p.code:
        return _out(p)
    existing = projects.id_by_code(conn, body.code)
    if existing is not None:
        raise _code_in_use(existing)
    projects.record_code_change(conn, project_id, p.code, body.code, user.user_id)
    p.code = body.code
    p.source = "ERP" if erp.exists(conn, body.code) else "LOCAL"
    projects.update(conn, p, user.user_id)
    return _out(p)


@router.put("/{project_id}/teams", response_model=ProjectOut)
def put_teams(
    project_id: int,
    body: TeamsPut,
    conn: oracledb.Connection = Depends(get_conn),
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
    conn: oracledb.Connection = Depends(get_conn),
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
    conn: oracledb.Connection = Depends(get_conn),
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
    conn: oracledb.Connection = Depends(get_conn),
    user: CurrentUser = Depends(current_user),
):
    return hub.hub(conn, project_id, user.team_code)
