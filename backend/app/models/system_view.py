"""Models for S12 System 기준 화면: registration list and value compare (api.md)."""

from datetime import date

from app.models.base import CamelModel


class ViewSystem(CamelModel):
    system_id: int
    system_code: str
    system_name: str
    scope: str
    description: str | None
    owners: list[str]  # names
    latest_version_no: int | None


class ListColumn(CamelModel):
    key: str  # Input Key (INPUT) or Section Key (SECTION)
    label: str
    kind: str  # INPUT / SECTION


class ListRow(CamelModel):
    registration_id: int
    project_id: int
    project_display_name: str
    revision_name: str | None
    status: str
    missing_count: int
    version_no: int
    support_start: date | None
    support_end: date | None  # the actual end (None: no end)
    support_end_default: bool  # the end is the default (MTO)
    values: dict[str, list[str]]  # column key -> values (SECTION: Item names)


class RegistrationListOut(CamelModel):
    system: ViewSystem
    counts: dict[str, int]
    columns: list[ListColumn]
    rows: list[ListRow]


class CompareColumn(CamelModel):
    registration_id: int
    label: str
    version_no: int
    status: str
    missing_count: int


class CompareCellOut(CamelModel):
    values: list[str]
    source: str | None
    absent: str | None  # NOT_IN_VERSION / NO_ITEM
    version_no: int | None
    diff: bool


class CompareRowOut(CamelModel):
    section_key: str
    section_name: str
    item: str | None
    input_key: str
    label: str
    required: bool
    cells: dict[str, CompareCellOut]  # registration id -> cell


class CompareOut(CamelModel):
    system: ViewSystem
    base: int
    columns: list[CompareColumn]
    rows: list[CompareRowOut]
