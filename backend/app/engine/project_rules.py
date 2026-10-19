"""Project rules that need no DB (spec.md → Project 허브)."""

import re
from typing import Any

# Fields compared with (and resynced from) the ERP Project.
# The PLM code links our Project to its ERP row, so it is never a difference (ADR-0025).
ERP_FIELDS = ("projectName", "plmName", "productType", "plmProjectCode")


def normalize_revision(name: str) -> str:
    """'evt 1' → 'EVT1': upper-case, no whitespace. ERP names are normalized the same way."""
    normalized = re.sub(r"\s+", "", name).upper()
    if not normalized:
        raise ValueError("blank revision name")
    return normalized


def display_name(project_name: str, aliases: dict[str, str], viewer_team: str | None) -> str:
    """The viewer team's Team Alias, else the common Project name."""
    return aliases.get(viewer_team or "", project_name)


def erp_diff(ours: dict[str, Any], erp: dict[str, Any] | None) -> list[dict[str, Any]]:
    if erp is None:
        return []
    return [
        {"field": f, "ours": ours.get(f), "erp": erp.get(f)}
        for f in ERP_FIELDS
        if ours.get(f) != erp.get(f)
    ]
