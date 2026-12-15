"""Responses of /api/v1/ext/*, the read API for department systems (ADR-0041)."""

from datetime import date, datetime
from typing import Literal

from app.models.base import CamelModel
from app.models.systems import InputType, Scope

ExtStatus = Literal["INCOMPLETE", "IN_PROGRESS", "DONE", "DEACTIVATED"]
ExtProjectStatus = Literal["ONGOING", "CLOSED"]  # Project Status, not a Registration's
ExtStatusFilter = Literal["INCOMPLETE", "IN_PROGRESS", "DONE", "DEACTIVATED", "ALL"]  # ALL alone


class ExtSystem(CamelModel):
    system_code: str
    system_name: str
    scope: Scope
    system_group: str | None


class ExtSystemListed(ExtSystem):
    in_use: bool


class ExtSystemList(CamelModel):
    systems: list[ExtSystemListed]


class ExtItem(CamelModel):
    section: str
    subcat_type: str
    name: str
    values: dict[str, list[str]]


class ExtGroupItem(CamelModel):
    name: str
    values: dict[str, list[str]]


class ExtGroup(CamelModel):
    """One zone of the input form with its values (P9zzs, ADR-0047). Common and Input Groups
    carry `values` (items None); an Item Section carries `items` (values None)."""

    name: str
    section_key: str
    subcat_type: str | None
    values: dict[str, list[str]] | None
    items: list[ExtGroupItem] | None


class ExtRegistration(CamelModel):
    project_id: int  # ours, never changes; a Project Code may repeat (ADR-0044)
    project_code: str
    project_name: str
    plm_code: str | None
    project_status: ExtProjectStatus
    revision: str | None  # None for a P System
    # The Revision's key (REVISION_ID), kept over renames; None for a P System (ADR-0046)
    project_revision_id: int | None
    status: ExtStatus
    missing_count: int
    support_start: date | None
    support_end: date | None  # the PRA Date when empty; None when both are empty
    version_no: int
    updated_at: datetime
    values: dict[str, list[str]]  # common Section, every Input Key an array
    items: list[ExtItem]
    groups: list[ExtGroup]  # the same values by the zones of the Registration's version


class ExtRegistrationList(CamelModel):
    system: ExtSystem
    registrations: list[ExtRegistration]


class ExtRegistrationOne(ExtRegistration):
    system: ExtSystem


class ExtInput(CamelModel):
    key: str
    label: str
    type: InputType
    required: bool
    multi: bool
    input_group_name: str  # the zone the Input shows in (P9zzs)


class ExtSection(CamelModel):
    key: str
    name: str
    subcat_type: str | None
    inputs: list[ExtInput]


class ExtInputs(CamelModel):
    system: ExtSystem
    version_no: int | None  # None = never published
    sections: list[ExtSection]


class ExtProjectRevision(CamelModel):
    project_revision_id: int
    revision_name: str


class ExtProject(CamelModel):
    project_id: int
    project_code: str
    project_name: str  # the NickName
    product_type_code: str | None
    product_type_name: str | None
    plm_code: str | None
    plm_name: str | None
    pra_date: date | None
    source: Literal["ERP", "LOCAL"]
    plm_linked: bool  # source == ERP, as judged when the Project was created or edited
    status: ExtProjectStatus
    created_at: datetime
    updated_at: datetime  # moves only when the Project row is edited
    revisions: list[str]
    project_revisions: list[ExtProjectRevision]  # the same Revisions in the same order


class ExtProjectList(CamelModel):
    projects: list[ExtProject]


class ExtProjectRef(CamelModel):
    project_id: int
    project_code: str
    project_name: str
    plm_code: str | None
    status: ExtProjectStatus


class ExtSystemRegistration(CamelModel):
    """One Registration of the Project on a System; the fields mean what ExtRegistration's do."""

    revision: str | None  # None for a P System
    project_revision_id: int | None
    status: ExtStatus
    missing_count: int
    support_start: date | None
    support_end: date | None
    version_no: int
    updated_at: datetime


class ExtProjectSystem(ExtSystem):
    registrations: list[ExtSystemRegistration]


class ExtProjectSystems(CamelModel):
    project: ExtProjectRef
    systems: list[ExtProjectSystem]
