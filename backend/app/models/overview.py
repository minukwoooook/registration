"""Models for S1 등록 현황 (GET /overview)."""

from datetime import date

from app.models.base import CamelModel
from app.models.recommendations import ReasonOut


class AlertTarget(CamelModel):
    screen: str  # S4 (System 추가) / S5 (입력)


class Alert(CamelModel):
    kind: str  # DUE_SOON / INCOMPLETE (alarm due) / MISSING_PREDECESSOR (no alarm)
    project_id: int
    revision_id: int | None
    system_id: int
    registration_id: int | None
    label: str
    missing_count: int | None
    days_left: int | None
    successors: list[str] = []  # MISSING_PREDECESSOR: the registered successors
    target: AlertTarget


class Counts(CamelModel):
    registered: int
    in_progress: int
    incomplete: int
    add_needed: int  # alarm due or missing predecessor, one per cell
    recommended: int


class Cell(CamelModel):
    """A Registration, or (registration_id None) a recommended cell."""

    revision_id: int | None
    revision_name: str | None
    registration_id: int | None
    status: str | None
    missing_count: int | None = None
    days_left: int | None = None
    recommend: list[ReasonOut] | None = None


class SystemColumn(CamelModel):
    cells: list[Cell]


class ProjectRowOut(CamelModel):
    project_id: int
    code: str
    display_name: str
    plm_name: str | None
    product_type: str | None
    revision_count: int
    pra_date: date | None
    counts: Counts
    system_column: SystemColumn | None = None


class SystemCounts(CamelModel):
    in_progress: int
    incomplete: int
    done: int
    deactivated: int
    add_needed: int
    recommended: int


class Chip(Cell):
    project_id: int
    display_name: str


class SystemRowOut(CamelModel):
    system_id: int
    name: str
    scope: str
    owner_names: list[str]
    counts: SystemCounts
    chips: list[Chip]


class OverviewOut(CamelModel):
    alerts: list[Alert]
    rows: list[ProjectRowOut] = []
    system_rows: list[SystemRowOut] = []
