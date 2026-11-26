"""Models for S1 Project System 현황 (GET /overview)."""

from datetime import date

from app.models.base import CamelModel
from app.models.recommendations import ReasonOut


class Counts(CamelModel):
    registered: int
    in_progress: int
    incomplete: int
    add_needed: int  # alarm due or missing predecessor, one per cell


class Cell(CamelModel):
    """A Registration, or (registration_id None) a 추가 필요 cell."""

    revision_id: int | None
    revision_name: str | None
    registration_id: int | None
    status: str | None
    missing_count: int | None = None
    days_left: int | None = None
    recommend: list[ReasonOut] | None = None


class RevisionRef(CamelModel):
    revision_id: int
    name: str


class Task(CamelModel):
    """남은 일 (spec.md → Project System 현황 페이지): an INCOMPLETE Registration (→ S5) or a
    추가 필요 cell (→ S4)."""

    kind: str  # INCOMPLETE / ADD_NEEDED
    system_id: int
    system_name: str
    revision_id: int | None
    revision_name: str | None
    registration_id: int | None
    missing_count: int | None
    days_left: int | None
    recommend: list[ReasonOut]


class ProjectRowOut(CamelModel):
    project_id: int
    code: str
    display_name: str
    plm_name: str | None
    product_type: str | None
    status: str  # Project Status: ONGOING / CLOSED
    revision_count: int
    pra_date: date | None
    revisions: list[RevisionRef]
    counts: Counts
    tasks: list[Task]


class SystemCounts(CamelModel):
    in_progress: int
    incomplete: int
    done: int
    deactivated: int
    add_needed: int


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
    rows: list[ProjectRowOut] = []
    system_rows: list[SystemRowOut] = []
