"""The only place that decides Registration Status and the missing count (ADR-0009).

Pure: the caller gathers the facts (RegFacts) and stores the result. Order of precedence:
DEACTIVATED > DONE > INCOMPLETE > IN_PROGRESS (spec.md → Registration Status).
Defaults count as filled (ADR-0012), so "filled" means "has a value", whatever its source.
Link Inputs (predecessor causes) are added in P6.
"""

from dataclasses import dataclass, field
from datetime import date


@dataclass(frozen=True)
class InputFacts:
    key: str
    required: bool


@dataclass(frozen=True)
class SectionFacts:
    key: str
    subcat: bool
    min_items: int
    inputs: list[InputFacts]


@dataclass(frozen=True)
class RegFacts:
    scope: str  # P / PR
    deactivated: bool
    support_end: date | None
    revision_mto: date | None  # PR: its Revision's MTO
    project_mtos: list[date | None]  # P: MTO of every Revision of the Project
    sections: list[SectionFacts]  # of the version the Registration follows
    items: dict[str, list[str]]  # section key -> active Item names
    filled: set[tuple[str, str | None]] = field(default_factory=set)  # (input key, item name)


@dataclass(frozen=True)
class Missing:
    section_key: str
    input_key: str | None
    item: str | None
    cause: str = "DIRECT"  # PREDECESSOR from P6
    detail: str | None = None  # MIN_ITEMS, PRED_EMPTY, PRED_DEACTIVATED


@dataclass(frozen=True)
class StatusResult:
    status: str
    missing_count: int
    missing: list[Missing]
    default_end: date | None
    effective_end: date | None


def default_support_end(
    scope: str, revision_mto: date | None, project_mtos: list[date | None]
) -> date | None:
    """PR: the Revision's MTO. P: the latest MTO, unless there is no Revision or any MTO is
    undecided. None means no end (MTO 미정)."""
    if scope == "PR":
        return revision_mto
    if not project_mtos or any(m is None for m in project_mtos):
        return None
    return max(project_mtos)


def _missing(facts: RegFacts) -> tuple[list[Missing], int]:
    out: list[Missing] = []
    count = 0
    for s in facts.sections:
        if not s.inputs:  # not shown to the PM (spec.md → Section)
            continue
        required = [i for i in s.inputs if i.required]
        if not s.subcat:
            for i in required:
                if (i.key, None) not in facts.filled:
                    out.append(Missing(s.key, i.key, None))
                    count += 1
            continue
        items = facts.items.get(s.key, [])
        short = s.min_items - len(items)
        if short > 0:
            out.append(Missing(s.key, None, None, detail="MIN_ITEMS"))
            count += short
        for item in items:
            for i in required:
                if (i.key, item) not in facts.filled:
                    out.append(Missing(s.key, i.key, item))
                    count += 1
    return out, count


def compute_status(facts: RegFacts, today: date) -> StatusResult:
    missing, count = _missing(facts)
    default_end = default_support_end(facts.scope, facts.revision_mto, facts.project_mtos)
    effective_end = facts.support_end or default_end
    if facts.deactivated:
        status = "DEACTIVATED"
    elif effective_end is not None and effective_end < today:
        status = "DONE"
    elif count > 0:
        status = "INCOMPLETE"
    else:
        status = "IN_PROGRESS"
    return StatusResult(status, count, missing, default_end, effective_end)
