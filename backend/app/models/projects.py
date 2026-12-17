"""Models for Projects, Revisions, ERP lookups and the S3 hub."""

from datetime import date

from pydantic import Field, field_validator

from app.compat import StrEnum
from app.models.base import CamelModel
from app.models.registrations import HubCommonSystem, HubMatrixRow


class ProjectSource(StrEnum):
    ERP = "ERP"
    LOCAL = "LOCAL"


class ProjectStatus(StrEnum):
    ONGOING = "ONGOING"
    CLOSED = "CLOSED"


# --- ERP (read-only views) -------------------------------------------------------------------


class RegisteredProject(CamelModel):
    """A Project of ours on an ERP row: its ID, Project Code and NickName."""

    id: int
    code: str
    name: str


class ErpProjectOut(CamelModel):
    code: str
    name: str | None  # the company table has Projects without a name
    plm_code: str | None
    plm_name: str | None
    product_type: str | None
    pra_date: date | None = None
    # Several Projects may share the row's PLM code (ADR-0048), by ID.
    registered_projects: list[RegisteredProject] = []


class ErpSearchOut(CamelModel):
    items: list[ErpProjectOut]
    total: int


class PlmNameOut(CamelModel):
    project_ids: list[int]
    erp_rows: list[ErpProjectOut]


class Milestone(CamelModel):
    code: str
    date: date | None


class RevisionCandidate(CamelModel):
    name: str  # normalized
    erp_name: str
    added: bool
    milestones: list[Milestone]


# --- Project ---------------------------------------------------------------------------------


def _not_blank(v: str | None) -> str | None:
    """A blank Project Code or NickName trims to NULL in Oracle and escapes the code + NickName
    check (ADR-0044), so it is refused like an empty one."""
    if v is not None and not v.strip():
        raise ValueError("Enter a value")
    return v


class ProjectIn(CamelModel):
    code: str = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=200)
    source: ProjectSource
    product_type: str = Field(min_length=1, max_length=50)
    # Required for ERP (checked by the endpoint); a LOCAL Project may not be in PLM yet (P9zzj).
    plm_code: str | None = Field(default=None, max_length=50)
    plm_name: str | None = Field(default=None, max_length=200)
    pra_date: date

    @field_validator("plm_code", "plm_name")
    @classmethod
    def _blank_is_none(cls, v: str | None) -> str | None:
        return v if v and v.strip() else None

    _blank = field_validator("code", "name")(_not_blank)


class ProjectPatch(CamelModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    product_type: str | None = Field(default=None, max_length=50)
    plm_code: str | None = Field(default=None, max_length=50)
    plm_name: str | None = Field(default=None, max_length=200)
    pra_date: date | None = None  # only applied when sent; null is refused (required)
    status: ProjectStatus | None = None
    attrs: dict[str, str | None] | None = None  # None value clears the attribute

    _blank = field_validator("name")(_not_blank)


class ResyncIn(CamelModel):
    fields: list[str] = Field(min_length=1)


class CodePatch(CamelModel):
    code: str = Field(min_length=1, max_length=50)
    # The NickName to save with it: the code + NickName pair is judged on both new values.
    name: str | None = Field(default=None, min_length=1, max_length=200)

    _blank = field_validator("code", "name")(_not_blank)


class TeamsPut(CamelModel):
    team_codes: list[str]


class AliasItem(CamelModel):
    team_code: str
    alias: str = Field(min_length=1, max_length=200)


class AliasesPut(CamelModel):
    aliases: list[AliasItem]


class ProjectOut(CamelModel):
    id: int
    code: str
    name: str
    source: ProjectSource
    status: ProjectStatus


class ProjectSummary(CamelModel):
    id: int
    code: str
    name: str
    display_name: str
    product_type: str | None
    status: ProjectStatus


# --- Revision --------------------------------------------------------------------------------


class RevisionIn(CamelModel):
    name: str  # normalized, then at most 50 UTF-8 bytes (api/revisions.py)


class RevisionPatch(CamelModel):
    name: str | None = None


class RevisionOut(CamelModel):
    id: int
    name: str
    milestones: list[Milestone] = []


# --- hub -------------------------------------------------------------------------------------


class ErpDiff(CamelModel):
    field: str
    ours: str | None
    erp: str | None


class ProjectAttrValue(CamelModel):
    key: str
    label: str
    value: str | None


class ProjectCard(CamelModel):
    id: int
    code: str
    name: str
    display_name: str
    product_type: str | None
    plm_code: str | None
    plm_name: str | None
    pra_date: date | None  # None: made before P9n (PRA 미정)
    source: ProjectSource
    status: ProjectStatus
    erp_diff: list[ErpDiff]
    erp_row_missing: bool  # an ERP Project whose PLM code no ERP row has (ADR-0025)
    teams: list[str]
    aliases: list[AliasItem]
    attrs: list[ProjectAttrValue]
    close_suggested: bool = False  # ONGOING and the PRA Date has passed


class HubOut(CamelModel):
    project: ProjectCard
    revisions: list[RevisionOut]
    common_systems: list[HubCommonSystem] = []  # P Registrations and recommendations
    revision_matrix: list[HubMatrixRow] = []  # PR Systems registered in some Revision
    recommended_only: list[HubMatrixRow] = []  # PR Systems only recommended


# --- /admin/aliases --------------------------------------------------------------------------


class ProjectTeamsOut(CamelModel):
    project_id: int
    code: str
    name: str
    teams: list[str]
    aliases: list[AliasItem]


class ProjectTeamsPut(CamelModel):
    project_id: int
    teams: list[str] | None = None  # None: unchanged
    aliases: list[AliasItem] | None = None


class BulkAliasesPut(CamelModel):
    projects: list[ProjectTeamsPut]
