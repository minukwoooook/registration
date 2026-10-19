"""Models for Projects, Revisions, ERP lookups and the S3 hub."""

from datetime import date

from pydantic import Field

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


class ErpProjectOut(CamelModel):
    code: str
    name: str | None  # the company table has Projects without a name
    plm_code: str | None
    plm_name: str | None
    product_type: str | None
    plm_project_code: str | None
    registered_project_id: int | None = None


class ErpSearchOut(CamelModel):
    items: list[ErpProjectOut]
    total: int


class Milestone(CamelModel):
    code: str
    date: date | None


class RevisionCandidate(CamelModel):
    name: str  # normalized
    erp_name: str
    added: bool
    milestones: list[Milestone]


# --- Project ---------------------------------------------------------------------------------


class ProjectIn(CamelModel):
    code: str = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=200)
    source: ProjectSource
    product_type: str | None = Field(default=None, max_length=50)
    plm_code: str | None = Field(default=None, max_length=50)
    plm_name: str | None = Field(default=None, max_length=200)
    plm_project_code: str | None = Field(default=None, max_length=50)


class ProjectPatch(CamelModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    product_type: str | None = Field(default=None, max_length=50)
    plm_code: str | None = Field(default=None, max_length=50)
    plm_name: str | None = Field(default=None, max_length=200)
    plm_project_code: str | None = Field(default=None, max_length=50)
    status: ProjectStatus | None = None
    attrs: dict[str, str | None] | None = None  # None value clears the attribute


class ResyncIn(CamelModel):
    fields: list[str] = Field(min_length=1)


class CodePatch(CamelModel):
    code: str = Field(min_length=1, max_length=50)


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
    name: str = Field(max_length=50)
    mto: date | None = None


class RevisionPatch(CamelModel):
    name: str | None = Field(default=None, max_length=50)
    mto: date | None = None  # only applied when sent (null clears it)


class RevisionOut(CamelModel):
    id: int
    name: str
    mto: date | None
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
    plm_project_code: str | None
    source: ProjectSource
    status: ProjectStatus
    erp_diff: list[ErpDiff]
    erp_row_missing: bool  # an ERP Project whose PLM code no ERP row has (ADR-0025)
    teams: list[str]
    aliases: list[AliasItem]
    attrs: list[ProjectAttrValue]
    close_suggested: bool = False  # ONGOING and the latest MTO has passed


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
