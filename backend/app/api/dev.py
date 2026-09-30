"""Local-only test helpers (D7). Registered only when DEV_CLOCK_ENABLED is set."""

from datetime import date

from fastapi import APIRouter

from app import clock
from app.models.base import CamelModel

router = APIRouter(prefix="/internal/dev")


class ClockIn(CamelModel):
    date: date | None


class ClockOut(CamelModel):
    today: date
    fixed: bool


@router.post("/clock", response_model=ClockOut)
def set_clock(body: ClockIn):
    """Fix "today" (DONE, D-N) to a date, or release it with null."""
    clock.set_fixed(body.date)
    return ClockOut(today=clock.today(), fixed=body.date is not None)
