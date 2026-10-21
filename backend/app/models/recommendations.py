"""Recommendation reasons shared by the hub, the System candidates and the overview."""

from datetime import date

from app.models.base import CamelModel


class ReasonOut(CamelModel):
    kind: str  # DEFAULT_SYSTEM / ALARM_DUE / SUCCESSOR_OF_REGISTERED / PREDECESSOR_OF_REGISTERED
    milestone: str | None = None  # ALARM_DUE
    milestone_date: date | None = None  # ALARM_DUE: the Milestone's date the alarm counts to
    days_left: int | None = None  # ALARM_DUE; negative once the Milestone has passed
    predecessors: list[str] = []  # SUCCESSOR_OF_REGISTERED: the registered predecessors
    successors: list[str] = []  # PREDECESSOR_OF_REGISTERED: the registered P successors
