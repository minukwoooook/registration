"""Request/response models for the ADMIN reference-data APIs and /lookups."""

import re
from datetime import datetime
from typing import Any

from pydantic import Field, field_validator

from app.engine.query_executor import QueryPurpose
from app.models.base import CamelModel

# --- ADMIN Query -----------------------------------------------------------------------------

_PREVIEW_BIND = re.compile(r"^(item_name|in_[a-z][a-z0-9_]*)$")


class QueryIn(CamelModel):
    purpose: QueryPurpose
    sql_text: str = Field(min_length=1)


class QueryPatch(CamelModel):
    sql_text: str = Field(min_length=1)


class QueryRef(CamelModel):
    kind: str
    id: int
    name: str


class AdminQueryOut(CamelModel):
    id: int
    purpose: QueryPurpose
    sql_text: str
    updated_by: str | None
    updated_at: datetime
    references: list[QueryRef] = []


class QueryTestIn(CamelModel):
    purpose: QueryPurpose
    sql_text: str = Field(min_length=1)
    sample_project_id: int | None = None
    sample_revision_id: int | None = None
    # :revision when there is no sample_revision_id: a Revision not added yet (S8 미리보기)
    sample_revision_name: str | None = None
    # HEALTH: the System whose check query this is; its binds are checked (P9j)
    system_id: int | None = None
    # :item_name and :in_<key> values, e.g. what the S8 preview has entered (P5).
    binds: dict[str, str | None] = {}

    @field_validator("binds")
    @classmethod
    def _only_item_and_inputs(cls, v: dict[str, str | None]) -> dict[str, str | None]:
        bad = [k for k in v if not _PREVIEW_BIND.match(k)]
        if bad:
            raise ValueError(f"item_name 또는 in_<key>만 줄 수 있습니다: {', '.join(bad)}")
        return v


class HealthJudged(CamelModel):
    status: str
    message: str


class QueryTestOut(CamelModel):
    columns: list[str]
    rows: list[list[Any]]
    truncated: bool
    health: HealthJudged | None = None  # HEALTH: how the result is judged (not stored)


# --- Checkbox plugins ------------------------------------------------------------------------


class PluginParamOut(CamelModel):
    name: str
    label: str
    required: bool


class ActionPluginOut(CamelModel):
    key: str
    label: str
    params: list[PluginParamOut]


class OptionApiParamOut(PluginParamOut):
    kind: str  # TEXT (fixed text or {{in.<key>}}) / JIRA (a Jira connection)


class OptionApiOut(CamelModel):
    key: str
    label: str
    params: list[OptionApiParamOut]


class JiraInstanceOut(CamelModel):
    key: str
    name: str


class OptionApisOut(CamelModel):
    apis: list[OptionApiOut]
    jira_instances: list[JiraInstanceOut]


class OptionApiTestIn(CamelModel):
    api_key: str
    params: dict[str, str] = {}  # templates already filled with the preview's values
    project_id: int | None = None  # the preview's sample, for the call context
    revision_id: int | None = None


# --- Sub Category type -----------------------------------------------------------------------


class SubcatTypeIn(CamelModel):
    type_code: str = Field(min_length=1, max_length=30)
    type_name: str = Field(min_length=1, max_length=100)
    list_query_id: int | None = None  # None = User Defined
    need_revision: bool = False
    use: bool = True


class SubcatTypePatch(CamelModel):
    type_name: str | None = Field(default=None, min_length=1, max_length=100)
    list_query_id: int | None = None  # only applied when sent (null clears it)
    need_revision: bool | None = None
    use: bool | None = None


class SubcatTypeOut(CamelModel):
    id: int
    type_code: str
    type_name: str
    list_query_id: int | None
    need_revision: bool
    use: bool
    user_defined: bool


# --- Project extension attributes ------------------------------------------------------------


class ProjectAttrDefIn(CamelModel):
    attr_key: str = Field(min_length=1, max_length=30)
    label: str = Field(min_length=1, max_length=100)
    sort_order: int = 0
    use: bool = True


class ProjectAttrDefPatch(CamelModel):
    label: str | None = Field(default=None, min_length=1, max_length=100)
    sort_order: int | None = None
    use: bool | None = None


class ProjectAttrDefOut(CamelModel):
    attr_key: str
    label: str
    sort_order: int
    use: bool


# --- Codes -----------------------------------------------------------------------------------


class CodeIn(CamelModel):
    code: str = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=200)
    sort_order: int = 0
    use: bool = True


class CodeGroupPut(CamelModel):
    codes: list[CodeIn]


class CodeOut(CamelModel):
    code: str
    name: str
    sort_order: int
    use: bool


class CodeGroupOut(CamelModel):
    group: str
    system_yn: bool
    codes: list[CodeOut]


# --- /lookups --------------------------------------------------------------------------------


class LookupCode(CamelModel):
    code: str
    name: str


class InputTypeAttrDefOut(CamelModel):
    input_type: str
    attr_key: str
    label: str
    value_kind: str
    required: bool
    multi: bool
    sort_order: int


class LookupSystem(CamelModel):
    system_id: int
    name: str
    scope: str
    group: str | None  # None = unclassified


class LookupsOut(CamelModel):
    systems: list[LookupSystem] = []  # published (S1 System filter)
    system_groups: list[str] = []  # every System's group once; unclassified left out
    product_types: list[LookupCode]
    codes: dict[str, list[LookupCode]]
    subcat_types: list[SubcatTypeOut]
    input_type_attr_defs: list[InputTypeAttrDefOut]
    project_attr_defs: list[ProjectAttrDefOut]
    teams: list[LookupCode]
