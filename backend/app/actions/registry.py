"""Checkbox plugin Actions (ADR-0014): code that checks what SQL cannot, e.g. a Jira permission.

A plugin declares the parameters it takes; ADMIN fills them per Checkbox as
`action_param.<name>` (fixed text and {{in.<key>}} templates). It returns (OK|FAIL, message);
an exception counts as an execution error. Plugins are registered at app start.
"""

from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class Param:
    name: str
    label: str
    required: bool = True


@dataclass(frozen=True)
class ActionContext:
    """The Registration the Checkbox belongs to, and who checked it."""

    project_code: str
    revision: str | None
    item_name: str | None
    user_id: str


@dataclass(frozen=True)
class Plugin:
    key: str
    label: str
    params: tuple[Param, ...]
    run: Callable[[dict[str, str], ActionContext], tuple[str, str]]


_plugins: dict[str, Plugin] = {}


def register(plugin: Plugin) -> None:
    _plugins[plugin.key] = plugin


def get(key: str) -> Plugin | None:
    return _plugins.get(key)


def all_plugins() -> list[Plugin]:
    return list(_plugins.values())


def clear() -> None:
    _plugins.clear()
