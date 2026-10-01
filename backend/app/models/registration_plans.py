"""Models for POST /registration-plans (spec.md → 선행 System 순차 등록)."""

from app.models.base import CamelModel


class PlanIn(CamelModel):
    system_id: int
    project_id: int
    revision_id: int | None = None


class PlanStep(CamelModel):
    system_id: int
    system_name: str
    scope: str
    revision_id: int | None


class PlanUnavailable(CamelModel):
    system_id: int
    system_name: str
    reason: str  # NOT_PUBLISHED / NOT_IN_USE


class PlanOut(CamelModel):
    steps: list[PlanStep]
    unavailable: list[PlanUnavailable]
