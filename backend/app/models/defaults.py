"""Models for Default Systems and Milestone Alarm Rules (S8 기본 적용 · 알람 탭, S10)."""

from datetime import date

from pydantic import Field

from app.models.base import CamelModel


class DefaultPtypesPut(CamelModel):
    product_types: list[str]


class MissingPredecessor(CamelModel):
    product_type: str
    system_id: int
    system_name: str


class DefaultPtypesOut(CamelModel):
    product_types: list[str]
    missing_predecessors: list[MissingPredecessor]


class SystemDefaultPtypes(CamelModel):
    system_id: int
    product_types: list[str]


class DefaultsPut(CamelModel):
    system_ids: list[int]


class DefaultPredecessor(CamelModel):
    system_id: int
    system_name: str
    in_defaults: bool


class DefaultRow(CamelModel):
    system_id: int
    system_name: str
    scope: str
    owner_names: list[str]
    predecessors: list[DefaultPredecessor]
    required_without_default: int


class ApplyExistingIn(CamelModel):
    system_ids: list[int] | None = None  # None: the whole default list


class ApplyItem(CamelModel):
    project_id: int
    project_display_name: str
    revision_id: int | None
    revision_name: str | None
    system_id: int
    system_name: str


class ApplyPreviewOut(CamelModel):
    items: list[ApplyItem]


class ApplyOut(CamelModel):
    created: int


# --- Alarm Rules -----------------------------------------------------------------------------


class AlarmRuleIn(CamelModel):
    product_type: str = Field(min_length=1, max_length=50)
    milestone: str = Field(min_length=1, max_length=20)
    days: list[int] = Field(min_length=1)


class AlarmRulePatch(CamelModel):
    product_type: str | None = Field(default=None, min_length=1, max_length=50)
    milestone: str | None = Field(default=None, min_length=1, max_length=20)
    days: list[int] | None = Field(default=None, min_length=1)


class NextSend(CamelModel):
    date: date
    days_before: int
    label: str  # Project/Revision display name


class AlarmRuleOut(CamelModel):
    id: int
    product_type: str
    milestone: str
    days: list[int]  # largest first
    next_send: NextSend | None = None
