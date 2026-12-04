"""Models for System definition, versions and Drafts (ADR-0007, ADR-0008)."""

from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, Field

from app.compat import StrEnum
from app.engine.system_group import clean_group
from app.models.base import CamelModel


class Scope(StrEnum):
    P = "P"
    PR = "PR"


class InputType(StrEnum):
    TEXT = "TEXT"
    DROPDOWN = "DROPDOWN"
    BUTTON = "BUTTON"
    CHECKBOX = "CHECKBOX"


# --- definition (the body of PUT /draft, and GET /draft, GET /versions/{vid}) ----------------


class AttrDef(CamelModel):
    key: str
    values: list[str]


class OptionDef(CamelModel):
    value: str = Field(min_length=1, max_length=4000)
    label: str = Field(min_length=1, max_length=4000)


class ReuseMode(StrEnum):
    LINK = "LINK"
    PREFILL = "PREFILL"


class ReuseDef(CamelModel):
    """Link/Prefill from an Input of a predecessor System (SYS_INPUT_VER.SRC_INPUT_ID)."""

    mode: ReuseMode
    system_code: str
    input_key: str
    system_name: str | None = None  # filled when read back; ignored on save


class InputDef(CamelModel):
    input_key: str
    type: InputType
    label: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    required: bool = False
    attrs: list[AttrDef] = []
    options: list[OptionDef] = []
    reuse: ReuseDef | None = None
    input_group: str | None = None  # display-only zone of a common Section Input (ADR-0031)

    @property
    def takes_many(self) -> bool:
        """A Dropdown or Button with multi_yn = Y: several values, one row each (spec.md →
        Input 타입). Every multi-value rule asks this."""
        return self.type in (InputType.DROPDOWN, InputType.BUTTON) and any(
            a.key == "multi_yn" and a.values[:1] == ["Y"] for a in self.attrs
        )


# The common Section's name is fixed; it is also the Common zone's name (spec.md → Section).
COMMON_SECTION_NAME = "Common"


def _clean_guide(raw: str | None) -> str | None:
    """Item guidance is stored trimmed; blank means none (spec.md → Section 정의)."""
    return (raw or "").strip() or None


ItemGuide = Annotated[str | None, AfterValidator(_clean_guide)]


class SectionDef(CamelModel):
    section_key: str
    name: str = Field(min_length=1, max_length=200)
    subcat_type: str | None = None  # SUBCAT_TYPE.TYPE_CODE; None = common Section
    min_items: int = Field(default=1, ge=0)
    # Item guidance of a User Defined Section (P9zq); the validator checks bytes and the type.
    item_label: ItemGuide = None
    item_description: ItemGuide = None
    item_placeholder: ItemGuide = None
    inputs: list[InputDef] = []


class Definition(CamelModel):
    sections: list[SectionDef] = []


class Change(CamelModel):
    kind: str
    section_key: str | None = None
    input_key: str | None = None


class DraftWarning(CamelModel):
    """A notice that never blocks saving or publishing (LINK_SOURCE_OPTIONAL, SYNC_REF_MISSING:
    one of the two keys is None, the detail is the statement's seq)."""

    section_key: str | None
    input_key: str | None
    reason: str
    detail: str


class VersionDefinitionOut(Definition):
    version_id: int
    system_id: int
    version_no: int | None
    state: str
    changes: list[Change] = []  # Draft only: against the latest published version
    warnings: list[DraftWarning] = []  # Draft only


class PublishIn(CamelModel):
    note: str | None = Field(default=None, max_length=1000)


class PublishOut(CamelModel):
    version_id: int
    version_no: int
    changes: list[Change]
    warnings: list[DraftWarning] = []


class VersionSummary(CamelModel):
    version_id: int
    version_no: int | None
    state: str
    note: str | None
    published_by: str | None
    published_at: datetime | None
    registration_count: int = 0  # Registrations that follow this version


class DisplaySection(CamelModel):
    section_key: str
    name: str | None = Field(default=None, min_length=1, max_length=200)
    sort_order: int | None = None
    # Item guidance: left out = kept, null or blank = cleared (docs/api.md → PATCH …/display).
    item_label: ItemGuide = None
    item_description: ItemGuide = None
    item_placeholder: ItemGuide = None

    def item_guide_set(self) -> dict[str, str | None]:
        """The Item guidance attributes this patch sends, by API name."""
        sent = {"item_label", "item_description", "item_placeholder"} & self.model_fields_set
        return {type(self).model_fields[f].alias or f: getattr(self, f) for f in sorted(sent)}


class DisplayInput(CamelModel):
    input_key: str
    label: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    sort_order: int | None = None


class DisplayPatch(CamelModel):
    sections: list[DisplaySection] = []
    inputs: list[DisplayInput] = []


# --- System ----------------------------------------------------------------------------------


class Owner(CamelModel):
    user_id: str
    name: str


SystemGroupName = Annotated[str, AfterValidator(clean_group)]


def _clean_owner_ids(ids: list[str]) -> list[str]:
    """Knox IDs as typed (ADR-0024): trimmed, blanks and duplicates dropped, order kept."""
    return list(dict.fromkeys(i.strip() for i in ids if i.strip()))


OwnerIds = Annotated[list[Annotated[str, Field(max_length=50)]], AfterValidator(_clean_owner_ids)]


class SystemIn(CamelModel):
    # Owners pick the System by it in their view SQL (spec.md → System 정의).
    system_code: str = Field(max_length=30, pattern=r"^[A-Z][A-Z0-9_]*$")
    system_name: str = Field(min_length=1, max_length=200)
    system_group: SystemGroupName
    description: str | None = Field(default=None, max_length=4000)
    scope: Scope
    owner_ids: OwnerIds = []


class SystemPatch(CamelModel):
    system_name: str | None = Field(default=None, min_length=1, max_length=200)
    system_group: SystemGroupName | None = None  # None: kept; a group cannot be emptied
    description: str | None = Field(default=None, max_length=4000)
    scope: Scope | None = None
    use: bool | None = None


class RegCounts(CamelModel):
    ongoing: int  # INCOMPLETE + IN_PROGRESS
    total: int


class SyncSummary(CamelModel):
    use: bool
    stopped: bool
    unresolved_failures: int  # failed and the Registration still exists


class SystemOut(CamelModel):
    id: int
    system_code: str
    system_name: str
    system_group: str | None  # None = unclassified (made before groups)
    description: str | None
    scope: Scope
    use: bool
    owners: list[Owner]
    latest_version_id: int | None
    latest_version_no: int | None  # None = never published ("미발행")
    draft_version_id: int | None
    health_check: bool  # a Health Check query in use (HEALTH_USE_YN and a query)
    registrations: RegCounts
    sync: SyncSummary
    updated_by: str | None
    updated_at: datetime


class OwnersPut(CamelModel):
    user_ids: OwnerIds


class UserOut(CamelModel):
    user_id: str
    name: str
    team_code: str
    team_name: str


# --- bulk apply (POST /admin/versions/{vid}/apply-preview, /apply) ----------------------------


class VersionApplyPreviewIn(CamelModel):
    from_version_ids: list[int] = Field(min_length=1)


class VersionApplyReason(CamelModel):
    kind: str  # DEFAULT_FILLED / MISSING_ADDED / MISSING_RESOLVED
    section_key: str
    input_key: str | None  # None: too few Items
    item: str | None
    values: list[str] = []  # DEFAULT_FILLED: the default


class VersionApplyItem(CamelModel):
    registration_id: int
    project_display_name: str
    revision_name: str | None
    from_version_no: int
    current_status: str
    current_missing: int
    after_status: str
    after_missing: int
    defaults_filled: int
    selected_by_default: bool
    reasons: list[VersionApplyReason]


class VersionApplyPreviewOut(CamelModel):
    version_no: int
    items: list[VersionApplyItem]


class VersionApplyIn(CamelModel):
    registration_ids: list[int] = Field(min_length=1)


class VersionApplyOut(CamelModel):
    applied: int
    retired: list[int]  # version numbers that became RETIRED


# --- PIVOT SQL (GET /admin/systems/{id}/pivot-sql) --------------------------------------------


class PivotSection(CamelModel):
    section_key: str
    name: str


class PivotOut(CamelModel):
    version_no: int
    section_key: str
    sections: list[PivotSection]
    sql: str
    long_sql: str  # every Section, one row per value (P9zzf)
