"""Models for Registrations: create, form, value save, support period, S4 candidates."""

from datetime import date
from enum import StrEnum

from pydantic import Field

from app.models.base import CamelModel
from app.models.systems import InputDef, SectionDef


class SaveSource(StrEnum):
    USER = "USER"
    COPY = "COPY"


class ValueChange(CamelModel):
    input_key: str
    item: str | None = None
    values: list[str]
    source: SaveSource = SaveSource.USER


class ItemRef(CamelModel):
    section_key: str
    name: str = Field(min_length=1, max_length=200)


class ValuesPatch(CamelModel):
    changes: list[ValueChange] = []
    items_added: list[ItemRef] = []
    items_removed: list[ItemRef] = []


class RegistrationIn(ValuesPatch):
    system_id: int
    project_id: int
    revision_id: int | None = None


class Warning(CamelModel):
    input_key: str
    item: str | None
    reason: str


class SaveOut(CamelModel):
    status: str
    missing_count: int
    invalidated: list[dict] = []  # Checkbox Actions re-run on save (P5)
    linked_updated: int = 0  # successors updated by Link sync (P6)
    warnings: list[Warning] = []


class CreateOut(SaveOut):
    id: int


class SupportPeriodPatch(CamelModel):
    support_start: date | None = None
    support_end: date | None = None


# --- form ------------------------------------------------------------------------------------


class FormInput(InputDef):
    depends_on: list[str] = []  # Input Keys the Input's queries bind as :in_<key>
    reuse: dict | None = None  # Link/Prefill from P6


class FormSection(SectionDef):
    inputs: list[FormInput] = []


class RefName(CamelModel):
    id: int
    name: str


class SystemRef(CamelModel):
    id: int
    code: str
    name: str
    scope: str


class ProjectRef(CamelModel):
    id: int
    code: str
    display_name: str


class RegistrationHeader(CamelModel):
    id: int
    system: SystemRef
    project: ProjectRef
    revision: RefName | None
    version_id: int
    version_no: int
    status: str
    missing_count: int
    origin: str
    support_start: date | None
    support_end: date | None
    support_end_default: date | None


class FormItem(CamelModel):
    section_key: str
    name: str
    in_source_list: bool = True  # checked against Block/Label lists from P5


class FormValue(CamelModel):
    input_key: str
    item: str | None
    values: list[str]
    source: str


class MissingOut(CamelModel):
    section_key: str
    input_key: str | None
    item: str | None
    cause: str
    detail: str | None


class FormOut(CamelModel):
    registration: RegistrationHeader | None  # None: S4 input step (new-form)
    predecessors: list[dict] = []  # P6
    sections: list[FormSection]
    items: list[FormItem]
    values: list[FormValue]
    missing: list[MissingOut]


# --- delete dry run, S4 candidates, hub ------------------------------------------------------


class DeletableRegistration(CamelModel):
    id: int
    system_name: str
    revision_name: str | None
    deletable: bool


class DeleteDryRun(CamelModel):
    deletable: bool
    registrations: list[DeletableRegistration]


class SystemCandidate(CamelModel):
    system_id: int
    code: str
    name: str
    description: str | None
    scope: str
    owner_names: list[str]
    registration_id: int | None
    status: str | None
    mine: bool  # the viewer is a System Owner


class HubCell(CamelModel):
    registration_id: int
    status: str
    missing_count: int


class HubCommonSystem(HubCell):
    system_id: int
    name: str


class HubMatrixRow(CamelModel):
    system_id: int
    name: str
    cells: dict[str, HubCell]  # revision id -> cell
