"""Jira project admin check (spec.md → 플러그인 Action): does the Jira account behind the token
(at.sec) have ADMINISTER_PROJECTS on the project? Jira Server/DC, PAT auth.

Registered only when JIRA_BASE_URL is set. A missing project is FAIL; any other non-200
response raises, so it counts as an execution error.
"""

import json
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable

from app.actions.registry import ActionContext, Param, Plugin

GetJson = Callable[[str, dict[str, str]], tuple[int, dict]]
TIMEOUT_S = 5


def _get_json(url: str, headers: dict[str, str]) -> tuple[int, dict]:
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, {}


def make_plugin(base_url: str, token: str, get_json: GetJson = _get_json) -> Plugin:
    def run(params: dict[str, str], ctx: ActionContext) -> tuple[str, str]:
        key = params["project_key"]
        query = urllib.parse.urlencode({"projectKey": key, "permissions": "ADMINISTER_PROJECTS"})
        status, body = get_json(
            f"{base_url.rstrip('/')}/rest/api/2/mypermissions?{query}",
            {"Authorization": f"Bearer {token}", "Accept": "application/json"},
        )
        if status in (400, 404):
            return "FAIL", f"Jira project not found: {key}"
        if status != 200:
            raise RuntimeError(f"Jira responded {status}")
        if body["permissions"]["ADMINISTER_PROJECTS"]["havePermission"]:
            return "OK", ""
        return "FAIL", f"The Jira integration account isn't an admin of project {key}"

    return Plugin(
        key="jira_project_admin",
        label="Jira project admin check",
        params=(Param("project_key", "Jira project key"),),
        run=run,
    )
