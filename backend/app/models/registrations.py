"""Models for Registrations: create, form, value save, support period, S4 candidates."""

from datetime import date, datetime
from typing import Literal

from pydantic import Field

from app.compat import StrEnum
from app.models.base import CamelModel
from app.models.recommendations import ReasonOut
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
    # PREDECESSOR: a predecessor step of a registration plan (DEFAULT_SYS is only for the server)
    origin: Literal["MANUAL", "PREDECESSOR"] = "MANUAL"


class EmbedRegistrationIn(ValuesPatch):
    """S5-E save into a Revision not added yet: POST /registrations with a Revision name."""

    system_id: int
    project_id: int
    revision_name: str


class EmbedLookupOut(CamelModel):
    """S5-E: where the popup entry leads (spec.md → System 페이지 팝업 진입)."""

    project_id: int
    system_id: int
    scope: str
    revision_id: int | None  # null for a P System, or a Revision not added yet
    revision_name: str | None  # normalized
    registration_id: int | None
    available: bool
    unavailable_reason: str | None


class Warning(CamelModel):
    input_key: str
    item: str | None
    reason: str


class Invalidated(CamelModel):
    """A check cleared because its Action, rerun on save, failed (ACTION_FAIL / ACTION_ERROR)."""

    input_key: str
    item: str | None
    reason: str
    message: str


class SaveOut(CamelModel):
    status: str
    missing_count: int
    invalidated: list[Invalidated] = []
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
    deactivated_by: str | None = None  # name of who deactivated it; None unless DEACTIVATED
    deactivated_at: datetime | None = None
    support_start: date | None
    support_end: date | None
    support_end_default: date | None


class FormItem(CamelModel):
    section_key: str
    name: str
    in_source_list: bool = True  # False: a Block/Label no longer in its list query result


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


class PredRevision(CamelModel):
    revision_id: int
    revision_name: str
    registration_id: int | None
    status: str | None


class FormPredecessor(CamelModel):
    system_id: int
    name: str
    description: str | None
    scope: str
    available: bool  # False: it cannot be registered now
    unavailable_reason: str | None  # NOT_PUBLISHED / NOT_IN_USE
    registration_id: int | None  # the predecessor Registration this one reads, if any
    status: str | None
    # A PR predecessor of a P System: its Registration in each Revision of the Project
    # (spec.md → PR 선행 → P 후행); registration_id and status are then None.
    revisions: list[PredRevision] | None


class LinkIssue(CamelModel):
    """A Link Input whose predecessor gives no value (also optional ones, not counted)."""

    input_key: str
    item: str | None
    detail: str  # PRED_EMPTY / PRED_DEACTIVATED
    predecessor_system_id: int  # the Link's source System
    predecessor_registration_id: int | None  # the Registration to fix; None: not registered


class FormOut(CamelModel):
    registration: RegistrationHeader | None  # None: S4 input step (new-form)
    version_id: int  # the version the form follows (for /runtime/* calls)
    predecessors: list[FormPredecessor] = []
    sections: list[FormSection]
    items: list[FormItem]
    values: list[FormValue]
    missing: list[MissingOut]
    link_issues: list[LinkIssue] = []


# --- history, delete -------------------------------------------------------------------------


class ValueEntry(CamelModel):
    """A REG_VALUE_HIST row."""

    kind: Literal["VALUE"] = "VALUE"
    at: datetime
    by: str
    by_name: str
    input_key: str
    label: str  # of the version the Registration follows; the key if it lacks the Input
    item: str | None
    value_seq: int
    old_value: str | None
    new_value: str | None
    source: str | None


class EventEntry(CamelModel):
    """A REG_EVENT_HIST row."""

    kind: Literal["EVENT"] = "EVENT"
    at: datetime
    by: str
    by_name: str
    event_type: str
    from_value: str | None
    to_value: str | None
    reason: str | None


class HistoryOut(CamelModel):
    entries: list[ValueEntry | EventEntry]
    next_cursor: str | None


class StatusOut(CamelModel):
    status: str
    missing_count: int


class SuccessorRef(CamelModel):
    registration_id: int
    system_name: str
    project_display_name: str
    revision_name: str | None


class RegDeleteOut(CamelModel):
    deletable: bool
    successors: list[SuccessorRef]  # Link successors, from P6


# --- 값 불러오기 ------------------------------------------------------------------------------


class CopySource(CamelModel):
    registration_id: int
    project_display_name: str
    project_code: str
    revision_name: str | None
    status: str
    version_no: int
    updated_at: datetime


class CopyPreviewIn(CamelModel):
    source_id: int


class CopyChange(CamelModel):
    input_key: str
    item: str | None
    values: list[str]
    current: list[str]  # the target's value now; non-empty and different = overwritten


class CopySkipped(CamelModel):
    input_key: str
    item: str | None = None  # PREFILL: the cell that has a predecessor value
    reason: str  # LINK / PREFILL / NOT_IN_VERSION


class CopyPreviewOut(CamelModel):
    changes: list[CopyChange]
    items_added: list[ItemRef]
    unmatched_items: list[ItemRef]
    skipped: list[CopySkipped]


# --- runtime (ADMIN Query · Action) ----------------------------------------------------------


class FormValues(CamelModel):
    """The screen's current values: common Section, and the Item the Input belongs to."""

    common: dict[str, str | None] = {}
    item: dict[str, str | None] = {}


class RuntimeIn(CamelModel):
    system_id: int
    version_id: int
    project_id: int
    revision_id: int | None = None
    revision_name: str | None = None  # a Revision not added yet (S5-E), instead of revision_id
    input_key: str | None = None  # options, action
    section_key: str | None = None  # subcat-candidates
    item: str | None = None
    form_values: FormValues = FormValues()


class OptionOut(CamelModel):
    value: str
    label: str


class OptionsOut(CamelModel):
    options: list[OptionOut]
    truncated: bool


class CandidatesOut(CamelModel):
    candidates: list[OptionOut]
    truncated: bool


class ActionOut(CamelModel):
    status: str  # OK / FAIL / ERROR
    message: str


# --- delete dry run, S4 candidates, hub ------------------------------------------------------


class DeletableRegistration(CamelModel):
    id: int
    system_name: str
    revision_name: str | None
    deletable: bool


class DeleteDryRun(CamelModel):
    deletable: bool
    registrations: list[DeletableRegistration]


class CandidatePredecessor(FormPredecessor):
    """registration_id is the one in this Project (PR: this Revision)."""

    missing_count: int | None


class SystemCandidate(CamelModel):
    system_id: int
    code: str
    name: str
    description: str | None
    scope: str
    group: str | None  # System Group; None = unclassified
    owner_names: list[str]
    registration_id: int | None
    status: str | None
    deactivated_by: str | None = None  # name of who deactivated it; None unless DEACTIVATED
    deactivated_at: datetime | None = None
    mine: bool  # the viewer is a System Owner
    recommend: list[ReasonOut] = []
    days_left: int | None = None
    predecessors: list[CandidatePredecessor] = []


class HubCell(CamelModel):
    """A Registration, or (registration_id None) a recommended cell."""

    registration_id: int | None
    status: str | None = None
    missing_count: int | None = None
    recommend: list[ReasonOut] | None = None
    days_left: int | None = None  # a due alarm of a recommended or INCOMPLETE cell


class HubCommonSystem(HubCell):
    system_id: int
    name: str
    group: str | None = None  # None = 미분류
    description: str | None = None


class HubMatrixRow(CamelModel):
    system_id: int
    name: str
    group: str | None = None  # None = 미분류
    description: str | None = None
    predecessors: list[str] = []
    default_system: bool = False
    cells: dict[str, HubCell]  # revision id -> cell
