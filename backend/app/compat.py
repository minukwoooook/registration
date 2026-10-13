"""Stand-ins for stdlib features newer than Python 3.10, the company runtime (ADR-0023)."""

from enum import Enum


class StrEnum(str, Enum):
    """Same str()/format/compare behavior as 3.11's enum.StrEnum."""

    def __str__(self) -> str:
        return self.value
