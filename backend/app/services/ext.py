"""/api/v1/ext/*: what department systems read about a System (ADR-0041, api.md → 외부 조회)."""

from datetime import datetime

import oracledb

from app.api.errors import ApiError
from app.engine.project_rules import normalize_revision
from app.engine.zones import Zone, zones_of
from app.models.ext import (
    ExtGroup,
    ExtGroupItem,
    ExtInput,
    ExtInputs,
    ExtItem,
    ExtProject,
    ExtProjectList,
    ExtProjectRef,
    ExtProjectRevision,
    ExtProjectSystem,
    ExtProjectSystems,
    ExtRegistration,
    ExtRegistrationList,
    ExtRegistrationOne,
    ExtSection,
    ExtSystem,
    ExtSystemList,
    ExtSystemListed,
    ExtSystemRegistration,
)
from app.models.systems import Scope, SystemOut
from app.repositories import ext as repo
from app.repositories import projects as project_repo
from app.repositories import systems, versioning
from app.repositories.ext import SummaryRow, ValueRow
from app.services import project_ref
from app.services.project_ref import ProjectRef


def _one_snapshot(conn: oracledb.Connection) -> None:
    """The list and its values are two queries; a read-only transaction makes them see the same
    moment, so a status or value saved in between cannot drop or mix values. Must run first."""
    with conn.cursor() as cur:
        cur.execute("SET TRANSACTION READ ONLY")


def _system(conn: oracledb.Connection, code: str) -> SystemOut:
    system = systems.get_by_code(conn, code)
    if system is None:
        raise ApiError(404, "NOT_FOUND", "No such System")
    return system


def _ext_system(s: SystemOut) -> ExtSystem:
    return ExtSystem(
        system_code=s.system_code, system_name=s.system_name, scope=s.scope,
        system_group=s.system_group,
    )


def system_list(conn: oracledb.Connection) -> ExtSystemList:
    """Every System, out of use included (its Registrations stay readable), by System Code."""
    return ExtSystemList(
        systems=[
            ExtSystemListed(**_ext_system(s).model_dump(), in_use=s.use)
            for s in systems.list_all(conn)
        ]
    )


def _zones(
    conn: oracledb.Connection, system_id: int, version_nos: set[int]
) -> dict[int, list[Zone]]:
    """The input form's zones of each version asked for, by version number."""
    ids = {v.version_no: v.version_id for v in versioning.list_versions(conn, system_id)}
    return {no: zones_of(versioning.load_definition(conn, ids[no])) for no in version_nos}


def _empty_groups(zones: list[Zone]) -> list[ExtGroup]:
    return [
        ExtGroup(
            name=z.name,
            section_key=z.section_key,
            subcat_type=z.subcat_type,
            values=None if z.subcat_type else {},
            items=[] if z.subcat_type else None,
        )
        for z in zones
    ]


def _zone_index(zones: list[Zone]) -> dict[tuple[str, str], int]:
    """Where a value goes in `groups`: ("input", key) in Common and the Input Groups,
    ("section", key) for an Item Section."""
    index: dict[tuple[str, str], int] = {}
    for n, z in enumerate(zones):
        if z.subcat_type:
            index[("section", z.section_key)] = n
        else:
            index.update({("input", k): n for k in z.input_keys})
    return index


def assemble(
    summaries: list[SummaryRow], values: list[ValueRow], zones: dict[int, list[Zone]]
) -> list[ExtRegistration]:
    """One Registration per summary row; each value goes to the common values or its Item, and
    again to its zone in `groups` (`zones` by version number). Values come sorted (Section, Item,
    Input Key, VALUE_SEQ), so the arrays keep that order and Items come by name."""
    index = {no: _zone_index(z) for no, z in zones.items()}
    regs: dict[tuple, ExtRegistration] = {}
    for s in summaries:
        regs[(s.project_id, s.revision)] = ExtRegistration(
            project_id=s.project_id,
            project_code=s.project_code,
            project_name=s.project_name,
            plm_code=s.plm_code,
            project_status=s.project_status,
            revision=s.revision,
            project_revision_id=s.project_revision_id,
            status=s.status,
            missing_count=s.missing_count,
            support_start=s.support_start.date() if s.support_start else None,
            support_end=s.support_end.date() if s.support_end else None,
            version_no=s.version_no,
            updated_at=s.updated_at,
            values={},
            items=[],
            groups=_empty_groups(zones[s.version_no]),
        )
    for v in values:
        reg = regs.get((v.project_id, v.revision))
        if reg is None:  # not asked for (another status or not updated since)
            continue
        # None for an Input outside the version (the view leaves those out)
        n = index[reg.version_no].get(
            ("input", v.input_key) if v.item is None else ("section", v.section)
        )
        if n is not None:
            group = reg.groups[n]
            if group.items is None:
                group_target = group.values
            else:
                if not group.items or group.items[-1].name != v.item:
                    group.items.append(ExtGroupItem(name=v.item, values={}))
                group_target = group.items[-1].values
            group_target.setdefault(v.input_key, []).append(v.text)
        if v.item is None:
            target = reg.values
        else:
            if not reg.items or (reg.items[-1].section, reg.items[-1].name) != (v.section, v.item):
                reg.items.append(
                    ExtItem(section=v.section, subcat_type=v.subcat_type, name=v.item, values={})
                )
            target = reg.items[-1].values
        target.setdefault(v.input_key, []).append(v.text)
    return list(regs.values())


def _no_zone(t: datetime | None) -> None:
    """Stored times have no zone (the DB server's own), so a zoned time cannot be compared."""
    if t is not None and t.tzinfo is not None:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "Give updatedSince without a time zone",
            [{"field": "updatedSince", "reason": "HAS_TIME_ZONE"}],
        )


def _status_filter(statuses: list[str] | None, default: list[str] | None) -> list[str] | None:
    """The statuses asked for; None = every status. ALL means every status and stands alone."""
    if not statuses:
        return default
    asked = set(statuses)
    if "ALL" not in asked:
        return sorted(asked)
    if len(asked) > 1:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "Give ALL alone",
            [{"field": "status", "reason": "ALL_WITH_OTHERS"}],
        )
    return None


def registrations(
    conn: oracledb.Connection,
    system_code: str,
    statuses: list[str] | None,
    updated_since: datetime | None,
) -> ExtRegistrationList:
    _no_zone(updated_since)
    statuses = _status_filter(statuses, ["IN_PROGRESS"])
    _one_snapshot(conn)
    system = _system(conn, system_code)
    rows = repo.summaries(
        conn, system.system_code, statuses=statuses, updated_since=updated_since
    )
    vals = repo.values(conn, system.system_code, statuses=statuses) if rows else []
    zones = _zones(conn, system.id, {r.version_no for r in rows})
    return ExtRegistrationList(
        system=_ext_system(system), registrations=assemble(rows, vals, zones)
    )


def _bad_revision(reason: str) -> ApiError:
    return ApiError(
        400, "VALIDATION_FAILED", "Check the Revision", [{"field": "revision", "reason": reason}]
    )


def registration(
    conn: oracledb.Connection, system_code: str, ref: ProjectRef, revision: str | None
) -> ExtRegistrationOne:
    _one_snapshot(conn)
    system = _system(conn, system_code)
    project_id = project_ref.resolve(conn, ref)
    if system.scope == Scope.P:
        if revision is not None:
            raise _bad_revision("NOT_ALLOWED")
        name = None
    else:
        try:
            name = normalize_revision(revision or "")
        except ValueError:
            raise _bad_revision("REQUIRED") from None
    key = {"project_id": project_id, "revision": name}
    rows = repo.summaries(conn, system.system_code, **key)
    if not rows:
        raise ApiError(404, "NOT_FOUND", "No such Registration")
    zones = _zones(conn, system.id, {r.version_no for r in rows})
    [reg] = assemble(rows, repo.values(conn, system.system_code, **key), zones)
    return ExtRegistrationOne(system=_ext_system(system), **reg.model_dump())


def inputs(conn: oracledb.Connection, system_code: str) -> ExtInputs:
    system = _system(conn, system_code)
    version = versioning.latest_published(conn, system.id)
    if version is None:
        return ExtInputs(system=_ext_system(system), version_no=None, sections=[])
    definition = versioning.load_definition(conn, version.version_id)
    zone_of = {k: z.name for z in zones_of(definition) for k in z.input_keys}
    sections = [
        ExtSection(
            key=s.section_key,
            name=s.name,
            subcat_type=s.subcat_type,
            inputs=[
                ExtInput(
                    key=i.input_key,
                    label=i.label,
                    type=i.type,
                    required=i.required,
                    multi=i.takes_many,
                    input_group_name=zone_of[i.input_key],
                )
                for i in s.inputs
            ],
        )
        for s in definition.sections
    ]
    return ExtInputs(system=_ext_system(system), version_no=version.version_no, sections=sections)


def projects(conn: oracledb.Connection) -> ExtProjectList:
    _one_snapshot(conn)
    revisions = repo.revisions(conn)
    return ExtProjectList(
        projects=[
            ExtProject(
                project_id=p.project_id,
                project_code=p.code,
                project_name=p.name,
                product_type_code=p.product_type,
                product_type_name=p.product_type_name,
                plm_code=p.plm_code,
                plm_name=p.plm_name,
                pra_date=p.pra_date.date() if p.pra_date else None,
                source=p.source,
                plm_linked=p.source == "ERP",
                status=p.status,
                created_at=p.created_at,
                updated_at=p.updated_at,
                revisions=[name for _, name in revisions.get(p.project_id, [])],
                project_revisions=[
                    ExtProjectRevision(project_revision_id=rid, revision_name=name)
                    for rid, name in revisions.get(p.project_id, [])
                ],
            )
            for p in repo.projects(conn)
        ]
    )


def project_systems(
    conn: oracledb.Connection, ref: ProjectRef, statuses: list[str] | None
) -> ExtProjectSystems:
    """The Systems one Project is registered on, each with its Registrations (no values).
    `statuses` None = every status."""
    statuses = _status_filter(statuses, None)
    _one_snapshot(conn)
    project_id = project_ref.resolve(conn, ref)
    p = project_repo.get(conn, project_id)
    grouped: dict[str, ExtProjectSystem] = {}
    for r in repo.project_registrations(conn, project_id, statuses):
        s = grouped.get(r.system_code)
        if s is None:
            s = grouped[r.system_code] = ExtProjectSystem(
                system_code=r.system_code, system_name=r.system_name, scope=r.scope,
                system_group=r.system_group, registrations=[],
            )
        s.registrations.append(
            ExtSystemRegistration(
                revision=r.revision,
                project_revision_id=r.project_revision_id,
                status=r.status,
                missing_count=r.missing_count,
                support_start=r.support_start.date() if r.support_start else None,
                support_end=r.support_end.date() if r.support_end else None,
                version_no=r.version_no,
                updated_at=r.updated_at,
            )
        )
    return ExtProjectSystems(
        project=ExtProjectRef(
            project_id=project_id,
            project_code=p.code,
            project_name=p.name,
            plm_code=p.plm_code,
            status=p.status,
        ),
        systems=list(grouped.values()),
    )
