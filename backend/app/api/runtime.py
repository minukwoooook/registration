"""/runtime/*: an Input's option query, Checkbox Action and Block/Label candidates (S4, S5).

They take (System, published version, Project, Revision) and the screen's current values, so
they work before the Registration exists and before the PM saves.
"""

import oracledb
from fastapi import APIRouter, Depends, Request

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser, current_user, current_user_released
from app.db import get_conn, unit_of_work
from app.models.registrations import (
    ActionOut,
    CandidatesOut,
    FormValues,
    OptionOut,
    OptionsOut,
    RuntimeIn,
)
from app.models.systems import InputDef
from app.repositories import projects, revisions, systems, versioning
from app.services import runtime
from app.services.registrations import Ctx, context, named_revision

router = APIRouter(prefix="/runtime")


def _bad(field: str, reason: str) -> ApiError:
    return ApiError(
        400, "VALIDATION_FAILED", "Check the target", [{"field": field, "reason": reason}]
    )


def _ctx(conn: oracledb.Connection, body: RuntimeIn) -> Ctx:
    system = systems.get(conn, body.system_id)
    version = versioning.get_version(conn, body.version_id)
    if system is None or version is None or version.system_id != system.id:
        raise ApiError(404, "NOT_FOUND", "System version not found")
    if version.state == "DRAFT":
        raise ApiError(404, "NOT_FOUND", "Not a published version")
    project = projects.get(conn, body.project_id)
    if project is None:
        raise ApiError(404, "NOT_FOUND", "Project not found")
    revision = None
    if body.revision_id is not None and body.revision_name is not None:
        raise _bad("revisionName", "REVISION_ID_AND_NAME")
    if system.scope == "P" and (body.revision_id is not None or body.revision_name is not None):
        field = "revisionId" if body.revision_id is not None else "revisionName"
        raise _bad(field, "REVISION_NOT_ALLOWED")
    if system.scope == "PR" and body.revision_name is not None:
        # A Revision the S5-E save will add (ADR-0037).
        revision = named_revision(conn, project.id, body.revision_name)
    elif system.scope == "PR":
        revision = revisions.get(conn, body.revision_id) if body.revision_id else None
        if revision is None or revision.project_id != project.id:
            raise _bad("revisionId", "REVISION_NOT_IN_PROJECT")
    return context(conn, system, version.version_id, project, revision)


def _input(ctx: Ctx, key: str | None) -> InputDef:
    if key not in ctx.inputs:
        raise ApiError(404, "NOT_FOUND", "Input not found")
    return ctx.inputs[key][0]


def _lookup(values: FormValues) -> runtime.Lookup:
    def lookup(key: str, item: str | None) -> list[str]:
        value = (values.item if item is not None else values.common).get(key)
        return [value] if value else []

    return lookup


@router.post("/options", response_model=OptionsOut)
def options(body: RuntimeIn, request: Request, user: CurrentUser = Depends(current_user_released)):
    """An option query runs inside the unit of work; an option API is called after the
    connection is back in the pool, so a slow outside system holds none (ADR-0042)."""
    with unit_of_work(request.app.state.pool) as conn:
        ctx = _ctx(conn, body)
        inp = _input(ctx, body.input_key)
        lookup = _lookup(body.form_values)
        if runtime.is_api(inp):
            call = runtime.prepare_api(ctx, inp, body.item, lookup, user.user_id)
        else:
            call = None
            pairs, truncated = runtime.options(conn, ctx, inp, body.item, lookup, user.user_id)
    if call is not None:
        pairs, truncated = runtime.OptionApiCalls().run(call), False
    return OptionsOut(
        options=[OptionOut(value=v, label=lab) for v, lab in pairs], truncated=truncated
    )


@router.post("/action", response_model=ActionOut)
def action(
    body: RuntimeIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    ctx = _ctx(conn, body)
    inp = _input(ctx, body.input_key)
    status, message = runtime.action(
        conn, ctx, inp, body.item, _lookup(body.form_values), user.user_id
    )
    return ActionOut(status=status, message=message)


@router.post("/subcat-candidates", response_model=CandidatesOut)
def subcat_candidates(
    body: RuntimeIn,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    ctx = _ctx(conn, body)
    section = ctx.section(body.section_key or "")
    if section is None or section.subcat_type is None:
        raise ApiError(404, "NOT_FOUND", "Sub Category Section not found")
    pairs, truncated = runtime.candidates(
        conn, ctx, section, _lookup(body.form_values), user.user_id
    )
    return CandidatesOut(
        candidates=[OptionOut(value=v, label=lab) for v, lab in pairs], truncated=truncated
    )
