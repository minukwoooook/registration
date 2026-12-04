"""Jira option APIs (spec.md → 옵션 API → Jira 옵션 API): Jira Data Center 10.3+, PAT.

Connections come from JIRA_INSTANCES and, per key, <KEY>_URL, <KEY>_NAME and <KEY>_TOKEN
(architecture.md). Only /rest/api/2/project and /rest/api/2/project/{key}, which keep their
shape across versions, are used.
"""

import json
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any

from app.option_apis import registry
from app.option_apis.registry import OptionApi, OptionApiError, OptionContext, Param

GetJson = Callable[[str, dict[str, str]], tuple[int, Any]]
TIMEOUT_S = 5


@dataclass(frozen=True)
class JiraConnection:
    key: str
    name: str
    url: str
    token: str


def connections_from_env(env: Mapping[str, str]) -> list[JiraConnection]:
    """The connections JIRA_INSTANCES lists. A listed key without URL or token stops the start."""
    out: list[JiraConnection] = []
    for key in [k.strip() for k in env.get("JIRA_INSTANCES", "").split(",") if k.strip()]:
        missing = [f"{key}_{x}" for x in ("URL", "TOKEN") if not env.get(f"{key}_{x}")]
        if missing:
            raise ValueError(f"Jira connection {key} needs {', '.join(missing)}")
        out.append(
            JiraConnection(
                key, env.get(f"{key}_NAME") or key, env[f"{key}_URL"], env[f"{key}_TOKEN"]
            )
        )
    return out


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """A redirect comes back as its 3xx status: following it would send the token on."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_opener = urllib.request.build_opener(_NoRedirect)


def _get_json(url: str, headers: dict[str, str]) -> tuple[int, Any]:
    req = urllib.request.Request(url, headers=headers)
    try:
        with _opener.open(req, timeout=TIMEOUT_S) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, None


def make_apis(conns: list[JiraConnection], get_json: GetJson = _get_json) -> list[OptionApi]:
    by_key = {c.key: c for c in conns}

    def connection(params: dict[str, str]) -> JiraConnection:
        c = by_key.get(params.get("jira", ""))
        if c is None:
            raise OptionApiError(f"Unknown Jira connection: {params.get('jira', '')}")
        return c

    def fetch(c: JiraConnection, path: str) -> tuple[int, Any]:
        headers = {"Authorization": f"Bearer {c.token}", "Accept": "application/json"}
        try:
            return get_json(c.url.rstrip("/") + path, headers)
        except OSError as e:  # timeout, refused, DNS: the whole connection is failing
            raise OptionApiError(f"{c.name} could not be reached: {e}", connection=c.key) from e
        except ValueError as e:  # not JSON
            raise OptionApiError(f"{c.name} sent a response we can't read") from e

    def instances(params: dict[str, str], ctx: OptionContext) -> list[tuple[str, str]]:
        return [(c.key, c.name) for c in conns]

    def projects(params: dict[str, str], ctx: OptionContext) -> list[tuple[str, str]]:
        c = connection(params)
        status, body = fetch(c, "/rest/api/2/project")
        if status != 200:
            raise OptionApiError(f"{c.name} responded {status}")
        if not isinstance(body, list):
            raise OptionApiError(f"{c.name} sent an unexpected project list")
        return [
            (p["key"], f"{p['key']} - {p.get('name', '')}") for p in body if not p.get("archived")
        ]

    def issue_types(params: dict[str, str], ctx: OptionContext) -> list[tuple[str, str]]:
        c = connection(params)
        key = params.get("project_key", "")
        if key in (".", ".."):  # kept by URL encoding: would be another path
            raise OptionApiError(f"Jira project not found in {c.name}: {key}")
        status, body = fetch(c, "/rest/api/2/project/" + urllib.parse.quote(key, safe=""))
        if status == 404:
            raise OptionApiError(f"Jira project not found in {c.name}: {key}")
        if status != 200:
            raise OptionApiError(f"{c.name} responded {status}")
        if not isinstance(body, dict) or not isinstance(body.get("issueTypes"), list):
            raise OptionApiError(f"{c.name} sent an unexpected project")
        names = [t["name"] for t in body["issueTypes"] if not t.get("subtask")]
        return [(n, n) for n in dict.fromkeys(names)]

    jira = Param("jira", "Jira", kind="JIRA")
    return [
        OptionApi("jira_instances", "Jira 목록", (), instances),
        OptionApi("jira_projects", "Jira – Project 목록", (jira,), projects),
        OptionApi(
            "jira_issue_types",
            "Jira – Issue Type 목록",
            (jira, Param("project_key", "Jira Project Key")),
            issue_types,
        ),
    ]


def register(conns: list[JiraConnection], get_json: GetJson = _get_json) -> None:
    """Registers the three Jira option APIs and the connection keys Drafts may name."""
    for api in make_apis(conns, get_json):
        registry.register(api)
    registry.set_jira_connections({c.key: c.name for c in conns})
