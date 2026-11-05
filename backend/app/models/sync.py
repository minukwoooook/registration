"""Models for Sync Query (api.md → /admin/systems/{id}/sync-query, spec.md → Sync Query)."""

from datetime import datetime
from typing import Literal

from pydantic import Field

from app.models.base import CamelModel


class SyncStatementIn(CamelModel):
    sql_text: str = Field(min_length=1)
    section_key: str | None = None  # None = once per Registration, else per Item of the Section


class SyncQueryPut(CamelModel):
    use: bool
    statements: list[SyncStatementIn]  # the whole list, in run order


class SyncStatementOut(CamelModel):
    seq: int
    sql_text: str
    section_key: str | None
    section_name: str | None  # in the latest definition; None when not there


class SyncBind(CamelModel):
    """A bind Sync statements may use, with the sample's value (S8 바인드 표)."""

    name: str  # without the colon
    label: str
    value: str | None  # several values joined with ","; Item Section Inputs are under `items`
    editable: bool
    section_key: str | None  # the Section of an in_* bind


class SyncItemValues(CamelModel):
    item_name: str
    values: dict[str, str | None]  # "in_<key>" of the Section's Inputs


class SyncBindsOut(CamelModel):
    registration_id: int | None  # this System's Registration on the sample, if any
    binds: list[SyncBind]
    items: dict[str, list[SyncItemValues]]  # per Item Section key, only with a Registration


class SyncTestIn(CamelModel):
    statements: list[SyncStatementIn] = Field(min_length=1)
    sample_project_id: int | None = None  # required, checked for a 400
    sample_revision_id: int | None = None
    binds: dict[str, str | None] = {}
    # per Item Section key and Item name, the Section Input values to use instead of the saved
    item_binds: dict[str, dict[str, dict[str, str | None]]] = {}


class SyncTestResult(CamelModel):
    seq: int
    item_name: str | None
    row_count: int


class SyncTestError(CamelModel):
    seq: int
    item_name: str | None
    message: str


class SyncTestOut(CamelModel):
    ok: bool
    results: list[SyncTestResult]
    error: SyncTestError | None


class SyncProblem(CamelModel):
    seq: int
    input_key: str | None
    section_key: str | None


class SyncStop(CamelModel):
    stopped_at: datetime
    run_id: int | None = None
    # the stopping attempt; None once its run is purged
    registration_id: int | None = None
    project_display_name: str | None = None  # None when the Registration was deleted
    revision_name: str | None = None
    fail_seq: int | None = None
    fail_item_name: str | None = None
    error: str | None = None


SyncStateName = Literal["PENDING", "RUNNING", "DONE", "SKIPPED", "FAILED"]


class RegistrationSyncOut(CamelModel):
    use: bool
    system_stopped: bool
    state: SyncStateName | None  # None: no Sync state yet
    last_applied_at: datetime | None
    last_error: str | None  # while failed


class SyncLastRun(CamelModel):
    run_id: int
    status: str
    skip_reason: str | None
    row_count: int | None
    error: str | None
    fail_seq: int | None
    fail_item_name: str | None
    def_hist_id: int | None
    finished_at: datetime | None


class SyncStateEntry(CamelModel):
    registration_id: int
    registration_deleted: bool
    project_display_name: str | None  # None when deleted
    revision_name: str | None
    state: SyncStateName
    event: str | None  # of the request not applied yet
    try_count: int
    next_run_at: datetime | None
    last_run: SyncLastRun | None


class SyncCounts(CamelModel):
    all: int
    fail: int


class SyncStatesOut(CamelModel):
    counts: SyncCounts
    entries: list[SyncStateEntry]
    next_cursor: str | None


class SyncRunEntry(CamelModel):
    run_id: int
    req_seq: int
    event: str | None
    try_no: int
    status: str
    skip_reason: str | None
    row_count: int | None
    error: str | None
    fail_seq: int | None
    fail_item_name: str | None
    def_hist_id: int | None
    started_at: datetime
    finished_at: datetime | None


class SyncRunsOut(CamelModel):
    entries: list[SyncRunEntry]
    next_cursor: str | None


class SyncHistStatement(CamelModel):
    seq: int
    sql_text: str
    section_key: str | None


class SyncHistEntry(CamelModel):
    hist_id: int
    use: bool
    statements: list[SyncHistStatement]
    changed_by: str
    changed_at: datetime


class SyncHistoryOut(CamelModel):
    entries: list[SyncHistEntry]
    next_cursor: str | None


class SyncResumeOut(CamelModel):
    system_id: int


class SyncRetryRegOut(CamelModel):
    registration_id: int


class SyncRetryOut(CamelModel):
    recovered: int  # cut-off attempts closed
    fail_mails: int
    queued: int  # handed to the Sync worker
    pending: int  # due but no room left


class SyncQueryOut(CamelModel):
    use: bool
    statements: list[SyncStatementOut]
    problems: list[SyncProblem]
    stop: SyncStop | None
    updated_by: str | None
    updated_at: datetime | None
