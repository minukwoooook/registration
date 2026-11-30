"""S5-E System page popup entry (spec.md → 4. System 추가·입력 페이지 → System 페이지 팝업 진입).

`lookup` only reads. `create` saves into a Revision not added yet: it adds the Revision with its
PR Default Systems and saves the target in the request's one transaction, through the same
service functions as the hub and S4/S5 (ADR-0037). Nothing here decides status or values.
"""

import oracledb

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser
from app.engine.project_rules import revision_name_fits
from app.models.registrations import (
    CreateOut,
    EmbedLookupOut,
    EmbedRegistrationIn,
    RegistrationIn,
    ValuesPatch,
)
from app.repositories import projects, revisions, systems
from app.repositories import registrations as repo
from app.services import defaults, registrations
from app.services.predecessors import unavailable_reason


def _not_found(field: str, message: str) -> ApiError:
    return ApiError(404, "NOT_FOUND", message, [{"field": field, "reason": "NOT_FOUND"}])


def lookup(conn, project_code: str, system_code: str, revision_name: str | None) -> EmbedLookupOut:
    project_id = projects.id_by_code(conn, project_code)
    if project_id is None:
        raise _not_found("projectCode", "Project not found")
    system = systems.get_by_code(conn, system_code)
    if system is None:
        raise _not_found("systemCode", "System not found")
    revision = None
    if system.scope == "PR":
        revision = registrations.named_revision(conn, project_id, revision_name or "")
    reg_id = None
    if revision is None or revision.id is not None:
        reg_id = repo.find(conn, system.id, project_id, revision.id if revision else None)
    reason = unavailable_reason(system.latest_version_id is not None, system.use)
    return EmbedLookupOut(
        project_id=project_id,
        system_id=system.id,
        scope=system.scope,
        revision_id=revision.id if revision else None,
        revision_name=revision.name if revision else None,
        registration_id=reg_id,
        available=reason is None,
        unavailable_reason=reason,
    )


def _add_revision(conn, project_id: int, name: str, user: CurrentUser) -> tuple[int, bool]:
    """(Revision ID, added now). One added meanwhile by someone else is reused."""
    try:
        rid = revisions.insert(conn, project_id, name, user.user_id)
    except oracledb.IntegrityError:
        # ORA-00001 rolls back only the statement: the Revision someone committed meanwhile.
        found = registrations.named_revision(conn, project_id, name)
        if found.id is None:  # another constraint refused it
            raise
        return found.id, False
    defaults.register_for_revision(conn, project_id, rid, user)
    return rid, True


def create(conn, body: EmbedRegistrationIn, user: CurrentUser) -> CreateOut:
    system, project, revision = registrations.check_target(
        conn, body.system_id, body.project_id, None, body.revision_name
    )
    assert revision is not None  # check_target refuses a Revision name for a P System
    if revision.id is None and not revision_name_fits(revision.name):
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "Revision names can be up to 50 bytes (UTF-8)",
            [{"field": "revisionName", "reason": "TOO_LONG"}],
        )
    if revision.id is None:
        rid, added = _add_revision(conn, project.id, revision.name, user)
    else:
        rid, added = revision.id, False
    values = ValuesPatch(
        changes=body.changes, items_added=body.items_added, items_removed=body.items_removed
    )
    existing = repo.find(conn, system.id, project.id, rid)
    if existing is not None and not added:
        raise registrations.already_added(existing)
    if existing is not None:  # just auto-registered as a PR Default System of the new Revision
        saved = registrations.save_values(conn, existing, values, user)
        return CreateOut(id=existing, **saved.model_dump())
    new = RegistrationIn(
        system_id=system.id, project_id=project.id, revision_id=rid, **values.model_dump()
    )
    return registrations.create(conn, new, user)
