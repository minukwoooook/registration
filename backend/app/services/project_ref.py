"""Which Project an outside caller means (the System page popup, the external read API).

A Project Code may repeat across products, so a caller names the Project by exactly one of our
Project ID, its PLM Project Code, or its Project Code with an optional NickName (ADR-0044).
A PLM Project Code may be shared too (ADR-0048): then only the ID or code + NickName name one.
"""

from dataclasses import dataclass

import oracledb

from app.api.errors import ApiError
from app.repositories import projects


@dataclass(frozen=True)
class ProjectRef:
    project_id: int | None = None
    plm_code: str | None = None
    project_code: str | None = None
    project_name: str | None = None


def _given(v: str | None) -> str | None:
    return v if v is not None and v.strip() else None


def _not_found(field: str) -> ApiError:
    return ApiError(
        404, "NOT_FOUND", "Project not found", [{"field": field, "reason": "NOT_FOUND"}]
    )


def resolve(conn: oracledb.Connection, ref: ProjectRef) -> int:
    plm_code, code, name = _given(ref.plm_code), _given(ref.project_code), _given(ref.project_name)
    keys = [k for k in (ref.project_id, plm_code, code) if k is not None]
    if len(keys) != 1 or (name is not None and code is None):
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "Give exactly one of projectId, plmCode or projectCode",
            [{"field": "project", "reason": "ONE_KEY_REQUIRED"}],
        )
    if ref.project_id is not None:
        if projects.get(conn, ref.project_id) is None:
            raise _not_found("projectId")
        return ref.project_id
    if plm_code is not None:
        return _one(projects.ids_by_plm_code(conn, plm_code), "plmCode")
    if name is not None:
        found = projects.id_by_code_and_name(conn, code, name)
        if found is None:
            raise _not_found("projectCode")
        return found
    return _one(projects.ids_by_code(conn, code), "projectCode")


_AMBIGUOUS = {
    "projectCode": "More than one Project uses this Project Code",
    "plmCode": "More than one Project uses this PLM Project Code",
}


def _one(ids: list[int], field: str) -> int:
    if not ids:
        raise _not_found(field)
    if len(ids) > 1:
        raise ApiError(
            409, "RULE_VIOLATION", _AMBIGUOUS[field], [{"field": field, "reason": "AMBIGUOUS"}]
        )
    return ids[0]
