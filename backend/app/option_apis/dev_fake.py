"""Local stand-ins for the Jira option APIs (registered when DEV_PLUGINS_ENABLED is set, never in
production): the real Jira option APIs over two in-memory Jira connections.

DEV_A has a few projects (PROJ1 has Defect/Drop/Task, BROKEN answers 500); DEV_B has 1,500,
over the 1,000-row limit option queries have.
"""

from typing import Any

from app.option_apis import jira
from app.option_apis.jira import JiraConnection

DEV_CONNECTIONS = [
    JiraConnection("DEV_A", "Dev Jira A", "https://dev-jira-a.local", "dev"),
    JiraConnection("DEV_B", "Dev Jira B", "https://dev-jira-b.local", "dev"),
]

_PROJECTS = {
    "dev-jira-a.local": [
        {"key": "PROJ1", "name": "Project One"},
        {"key": "PROJ2", "name": "Project Two"},
        {"key": "ABC", "name": "Alpha"},
        {"key": "OLD", "name": "Archived", "archived": True},
        {"key": "BROKEN", "name": "Broken"},
    ],
    "dev-jira-b.local": [{"key": f"B{i:04}", "name": f"Bulk {i}"} for i in range(1500)],
}
_TYPES = ["Defect", "Drop", "Task"]


def _get_json(url: str, headers: dict[str, str]) -> tuple[int, Any]:
    host, path = url.split("/")[2], "/" + url.split("/", 3)[3]
    projects = _PROJECTS.get(host, [])
    if path == "/rest/api/2/project":
        return 200, projects
    key = path.rsplit("/", 1)[1]
    if key == "BROKEN":
        return 500, None
    if not any(p["key"] == key for p in projects):
        return 404, None
    types = [{"name": f"{key} {t}" if key != "PROJ1" else t, "subtask": False} for t in _TYPES]
    return 200, {"key": key, "issueTypes": [*types, {"name": "Sub-task", "subtask": True}]}


def register() -> None:
    jira.register(DEV_CONNECTIONS, _get_json)
