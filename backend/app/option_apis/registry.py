"""Option APIs (spec.md → 옵션 API, ADR-0042): Dropdown/Button options from an outside system.

An option API declares its params; ADMIN fills them per Input as `option_api_param.<name>`. A
TEXT param takes fixed text and {{in.<key>}} templates; a JIRA param names a Jira connection
(a configured key, or a "Jira list" Input). It returns (value, label) pairs and raises
OptionApiError when it fails. Option APIs and the Jira connections are registered at app start.
"""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

ParamKind = Literal["TEXT", "JIRA"]


@dataclass(frozen=True)
class Param:
    name: str
    label: str
    required: bool = True
    kind: ParamKind = "TEXT"


@dataclass(frozen=True)
class OptionContext:
    """The Registration the options are for. No Item name, so one save can reuse a result for
    every Item with the same arguments (spec.md → 옵션 API → 실행)."""

    project_code: str | None
    revision: str | None


class OptionApiError(Exception):
    """The call failed. `connection` is set when the whole connection is failing (timeout,
    unreachable), so one save does not call it again."""

    def __init__(self, message: str, connection: str | None = None):
        super().__init__(message)
        self.connection = connection


@dataclass(frozen=True)
class OptionApi:
    key: str
    label: str
    params: tuple[Param, ...]
    run: Callable[[dict[str, str], OptionContext], list[tuple[str, str]]]


_apis: dict[str, OptionApi] = {}
_jira: dict[str, str] = {}  # Jira connection key -> display name


def register(api: OptionApi) -> None:
    _apis[api.key] = api


def get(key: str) -> OptionApi | None:
    return _apis.get(key)


def all_apis() -> list[OptionApi]:
    return list(_apis.values())


def set_jira_connections(names: dict[str, str]) -> None:
    _jira.clear()
    _jira.update(names)


def jira_connections() -> dict[str, str]:
    return dict(_jira)


def clear() -> None:
    _apis.clear()
    _jira.clear()
