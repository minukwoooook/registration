"""Default Systems: per-System and per-Product-Type configuration, auto-registration on Project
and Revision creation, and "apply to ongoing Projects" (spec.md → Default System, ORIGIN).

Auto-registration goes through registrations.create, so a default Registration gets Link,
Prefill, defaults and its status like any other, in the same transaction.
"""

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser
from app.models.defaults import (
    ApplyItem,
    DefaultPredecessor,
    DefaultPtypesOut,
    DefaultRow,
    MissingPredecessor,
    SystemDefaultPtypes,
)
from app.models.registrations import RegistrationIn
from app.models.systems import Definition, SystemOut
from app.repositories import defaults as repo
from app.repositories import predecessors, projects, revisions, systems, versioning
from app.repositories import registrations as regs
from app.repositories.projects import ProjectRow
from app.services import ready_mail, registrations


def check_product_types(conn, codes: list[str], field: str) -> None:
    known = repo.product_type_codes(conn)
    unknown = [c for c in codes if c not in known]
    if unknown:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "없는 Product Type입니다",
            [{"field": field, "reason": "UNKNOWN_PRODUCT_TYPE", "detail": c} for c in unknown],
        )


def product_type_or_404(conn, code: str) -> None:
    if code not in repo.product_type_codes(conn):
        raise ApiError(404, "NOT_FOUND", "Product Type이 없습니다")


# --- configuration ---------------------------------------------------------------------------


def system_ptypes(conn, system_id: int) -> DefaultPtypesOut:
    """The System's Product Types, warning about predecessors missing from their lists."""
    codes = repo.by_system(conn).get(system_id, [])
    lists = repo.by_product_type(conn)
    missing = [
        MissingPredecessor(product_type=code, system_id=p.id, system_name=p.name)
        for code in codes
        for p in predecessors.predecessors(conn, system_id)
        if p.id not in lists.get(code, set())
    ]
    return DefaultPtypesOut(product_types=codes, missing_predecessors=missing)


def put_system_ptypes(conn, system_id: int, codes: list[str], user_id: str) -> DefaultPtypesOut:
    check_product_types(conn, codes, "productTypes")
    repo.set_for_system(conn, system_id, codes, user_id)
    return system_ptypes(conn, system_id)


def all_ptypes(conn) -> list[SystemDefaultPtypes]:
    return [
        SystemDefaultPtypes(system_id=sid, product_types=codes)
        for sid, codes in repo.by_system(conn).items()
    ]


def _required_without_default(defn: Definition) -> int:
    """Required common Inputs a new Registration leaves empty (no default, no reuse)."""
    count = 0
    for s in defn.sections:
        if s.subcat_type is not None:
            continue
        for i in s.inputs:
            source = next((a.values for a in i.attrs if a.key == "default_source"), [])
            if i.required and i.reuse is None and source[:1] not in (["STATIC"], ["QUERY"]):
                count += 1
    return count


def rows(conn, code: str) -> list[DefaultRow]:
    product_type_or_404(conn, code)
    listed = repo.by_product_type(conn).get(code, set())
    out = []
    for s in systems.list_all(conn):
        if s.id not in listed:
            continue
        defn = (
            versioning.load_definition(conn, s.latest_version_id)
            if s.latest_version_id
            else Definition()
        )
        out.append(
            DefaultRow(
                system_id=s.id,
                system_name=s.system_name,
                scope=s.scope,
                owner_names=[o.name for o in s.owners],
                predecessors=[
                    DefaultPredecessor(
                        system_id=p.id, system_name=p.name, in_defaults=p.id in listed
                    )
                    for p in predecessors.predecessors(conn, s.id)
                ],
                required_without_default=_required_without_default(defn),
            )
        )
    return out


def put_rows(conn, code: str, system_ids: list[int], user_id: str) -> list[DefaultRow]:
    product_type_or_404(conn, code)
    known = {s.id for s in systems.list_all(conn)}
    unknown = [i for i in system_ids if i not in known]
    if unknown:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "없는 System입니다",
            [{"field": "systemIds", "reason": "UNKNOWN_SYSTEM", "detail": str(i)} for i in unknown],
        )
    repo.set_for_product_type(conn, code, system_ids, user_id)
    return rows(conn, code)


# --- registration ----------------------------------------------------------------------------


def _eligible(s: SystemOut) -> bool:
    return s.latest_version_id is not None and s.use


def _missing(
    conn, project: ProjectRow, only: set[int] | None
) -> list[tuple[SystemOut, int | None]]:
    """(System, Revision) pairs of the Project's Product Type defaults not registered yet."""
    listed = repo.by_product_type(conn).get(project.product_type or "", set())
    revs = revisions.list_for(conn, project.id)
    out = []
    for s in systems.list_all(conn):
        if s.id not in listed or not _eligible(s) or (only is not None and s.id not in only):
            continue
        for rev_id in [None] if s.scope == "P" else [r.id for r in revs]:
            if regs.find(conn, s.id, project.id, rev_id) is None:
                out.append((s, rev_id))
    return out


def _create(conn, s: SystemOut, project_id: int, revision_id: int | None, user: CurrentUser):
    body = RegistrationIn(system_id=s.id, project_id=project_id, revision_id=revision_id)
    registrations.create(conn, body, user, origin="DEFAULT_SYS")


def register_for_project(conn, project_id: int, user: CurrentUser) -> None:
    """On Project creation: the P Default Systems of its Product Type."""
    project = projects.get(conn, project_id)
    with ready_mail.bundled(conn):
        for s, rev_id in _missing(conn, project, None):
            if s.scope == "P":
                _create(conn, s, project_id, rev_id, user)


def register_for_revision(conn, project_id: int, revision_id: int, user: CurrentUser) -> None:
    """On Revision creation: the PR Default Systems of the Project's Product Type."""
    project = projects.get(conn, project_id)
    with ready_mail.bundled(conn):
        for s, rev_id in _missing(conn, project, None):
            if rev_id == revision_id:
                _create(conn, s, project_id, rev_id, user)


def _apply_targets(conn, code: str, only: list[int] | None, viewer_team: str | None):
    product_type_or_404(conn, code)
    wanted = set(only) if only is not None else None
    out = []
    for p in projects.list_all(conn):
        if p.product_type != code or p.status != "ONGOING":
            continue
        names = {r.id: r.name for r in revisions.list_for(conn, p.id)}
        order = {rid: i for i, rid in enumerate(names)}
        shown = registrations.display_name(conn, p, viewer_team)
        pairs = sorted(
            _missing(conn, p, wanted),
            key=lambda x: (x[1] is not None, order.get(x[1], -1), x[0].system_code),
        )
        for s, rev_id in pairs:
            item = ApplyItem(
                project_id=p.id,
                project_display_name=shown,
                revision_id=rev_id,
                revision_name=names.get(rev_id),
                system_id=s.id,
                system_name=s.system_name,
            )
            out.append((item, s))
    return out


def apply_preview(conn, code: str, only: list[int] | None, user: CurrentUser) -> list[ApplyItem]:
    return [item for item, _ in _apply_targets(conn, code, only, user.team_code)]


def apply(conn, code: str, only: list[int] | None, user: CurrentUser) -> int:
    targets = _apply_targets(conn, code, only, user.team_code)
    with ready_mail.bundled(conn):
        for item, s in targets:
            _create(conn, s, item.project_id, item.revision_id, user)
    return len(targets)
