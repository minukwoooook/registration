"""PIVOT SQL for System owners: one System Version and Section (spec.md → 조회 SQL 복사)."""

import oracledb

from app.api.errors import ApiError
from app.engine.pivot_sql import PivotSpec, build, build_long
from app.models.systems import PivotOut, PivotSection, SystemOut
from app.repositories import versioning


def pivot_sql(
    conn: oracledb.Connection,
    system: SystemOut,
    version_no: int | None,
    section_key: str,
    active_only: bool,
) -> PivotOut:
    published = [v for v in versioning.list_versions(conn, system.id) if v.state != "DRAFT"]
    if version_no is None:
        version_no = system.latest_version_no
    version = next((v for v in published if v.version_no == version_no), None)
    if version is None:
        raise ApiError(404, "NOT_FOUND", "버전이 없습니다")
    defn = versioning.load_definition(conn, version.version_id)
    section = next((s for s in defn.sections if s.section_key == section_key), None)
    if section is None:
        raise ApiError(404, "NOT_FOUND", "Section이 없습니다")
    spec = PivotSpec(
        system_code=system.system_code,
        scope=system.scope,
        section_key=section_key,
        item_section=section.subcat_type is not None,
        input_keys=[i.input_key for i in section.inputs],
        active_only=active_only,
    )
    return PivotOut(
        version_no=version_no,
        section_key=section_key,
        sections=[PivotSection(section_key=s.section_key, name=s.name) for s in defn.sections],
        sql=build(spec),
        long_sql=build_long(system.system_code, system.scope, active_only),
    )
