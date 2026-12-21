"""Project rules that need no DB (spec.md → Project 허브)."""

import re
from datetime import date, timedelta
from typing import Any

# Fields compared with (and resynced from) the ERP Project.
# The PLM code links our Project to its ERP row, so it is never a difference (ADR-0025).
# The NickName (projectName) is ours (ADR-0027). The PRA Date is a default the PM may change
# and is compared only when the ERP row has one (ADR-0028).
ERP_FIELDS = ("plmName", "productType", "praDate")

# Fields an ERP Project takes from its ERP row; the PM fills them only where the row is empty.
LOCKED_FIELDS = ("productType", "plmName", "plmCode")


def normalize_revision(name: str) -> str:
    """'evt 1' → 'EVT1': upper-case, no whitespace. ERP names are normalized the same way."""
    normalized = re.sub(r"\s+", "", name).upper()
    if not normalized:
        raise ValueError("blank revision name")
    return normalized


REVISION_NAME_MAX_BYTES = 50  # PROJECT_REVISION.REVISION_NAME VARCHAR2(50), byte semantics


def revision_name_fits(name: str) -> bool:
    """A normalized name the column holds (UTF-8 bytes, like the System Group check)."""
    return len(name.encode("utf-8")) <= REVISION_NAME_MAX_BYTES


def display_name(project_name: str, aliases: dict[str, str], viewer_team: str | None) -> str:
    """The viewer team's Team Alias, else the common Project name."""
    return aliases.get(viewer_team or "", project_name)


def locked_changes(
    current: dict[str, Any], new: dict[str, Any], erp: dict[str, Any] | None
) -> list[str]:
    """Fields in `new` that change a value the linked ERP row has. No row: nothing is locked."""
    if erp is None:
        return []
    return [
        f
        for f in LOCKED_FIELDS
        if f in new and new[f] != current.get(f) and erp.get(f) not in (None, "")
    ]


def erp_diff(ours: dict[str, Any], erp: dict[str, Any] | None) -> list[dict[str, Any]]:
    if erp is None:
        return []
    return [
        {"field": f, "ours": ours.get(f), "erp": erp.get(f)}
        for f in ERP_FIELDS
        if ours.get(f) != erp.get(f) and not (f == "praDate" and erp.get(f) is None)
    ]


def close_due(pra_date: date | None, today: date) -> bool:
    """Automatic close (ADR-0049): from 30 days after the PRA Date (9/1 → 10/1). No PRA Date:
    never."""
    return pra_date is not None and today >= pra_date + timedelta(days=30)
