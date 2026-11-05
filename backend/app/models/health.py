"""Models for Health Check: the System's check query, results, the heatmap and jobs."""

from datetime import datetime

from pydantic import Field

from app.models.base import CamelModel


class HealthQueryPut(CamelModel):
    sql_text: str | None = Field(default=None, min_length=1)  # None removes the query
    use: bool


class HealthRecent(CamelModel):
    """Latest results of the System's Registrations."""

    ok: int
    warn: int
    fail: int
    last_checked_at: datetime | None


class HealthItem(CamelModel):
    """A Registration's latest result (S8 최근 결과)."""

    registration_id: int
    label: str  # Project/Revision as the viewer names it
    status: str
    message: str | None
    streak: int
    checked_at: datetime


class HealthQueryOut(CamelModel):
    sql_text: str | None
    use: bool
    recent: HealthRecent
    items: list[HealthItem]  # worst first, at most 10


class HealthBind(CamelModel):
    """A bind the check query may use, with the sample's value (S8 바인드 표)."""

    name: str  # without the colon, e.g. in_spec_path
    label: str
    value: str | None
    editable: bool  # in_*: the ADMIN may change it for the test run


class HealthBindsOut(CamelModel):
    registration_id: int | None  # this System's Registration on the sample, if any
    binds: list[HealthBind]


class CheckOut(CamelModel):
    """A stored check result (POST /health/{regId}/run)."""

    status: str
    message: str
    streak: int
    checked_at: datetime


class CheckJobOut(CamelModel):
    checked: int


class PurgeOut(CamelModel):
    health_hist: int
    job_runs: int
    sync_runs: int
    sync_states: int  # of deleted Registrations


class HistoryEntry(CamelModel):
    status: str
    message: str | None
    checked_at: datetime


class HealthHistoryOut(CamelModel):
    entries: list[HistoryEntry]
    next_cursor: str | None


class HeatmapDetail(CamelModel):
    """One Registration in a cell (a PR System cell has one per Revision)."""

    registration_id: int
    revision_name: str | None
    state: str
    message: str | None
    streak: int
    checked_at: datetime | None
    no_check: bool  # its System has no query in use ("체크 없음")


class HeatmapCell(CamelModel):
    state: str  # the highest-priority state of `detail`
    detail: list[HeatmapDetail]


class HeatmapColumn(CamelModel):
    system_id: int
    name: str
    scope: str


class HeatmapRow(CamelModel):
    project_id: int
    display_name: str
    product_type: str | None
    revision_id: int | None = None  # revision view only
    revision_name: str | None = None
    cells: dict[str, HeatmapCell]  # System id -> cell; none = unregistered


class ProjectOption(CamelModel):
    project_id: int
    display_name: str


class HeatmapOut(CamelModel):
    summary: dict[str, int]  # state -> Registrations shown
    columns: list[HeatmapColumn]
    rows: list[HeatmapRow]
    checked_at: datetime | None
    project_options: list[ProjectOption]  # the Project filter: team and status filters only


class JobStarted(CamelModel):
    job_id: int


class JobOut(CamelModel):
    job_id: int
    type: str
    status: str  # RUNNING / DONE / FAILED
    total: int
    done: int
    started_at: datetime
    finished_at: datetime | None
    error: str | None
