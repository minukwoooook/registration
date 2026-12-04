"""Jira option APIs (spec.md → 옵션 API → Jira 옵션 API): Jira Data Center 10.3+, PAT."""

import pytest

from app.option_apis.jira import JiraConnection, make_apis
from app.option_apis.registry import OptionApiError, OptionContext, Param

CTX = OptionContext(project_code="PRJ1", revision=None)
CONNS = [
    JiraConnection("JIRA_A", "DS Jira", "https://jira-a.example/", "token-a"),
    JiraConnection("JIRA_B", "MX Jira", "https://jira-b.example", "token-b"),
]


class FakeJira:
    """URL -> (status, body), or an exception to raise for that URL."""

    def __init__(self, routes: dict):
        self.routes, self.calls = routes, []

    def __call__(self, url: str, headers: dict[str, str]):
        self.calls.append((url, headers))
        got = self.routes.get(url, (404, {}))
        if isinstance(got, Exception):
            raise got
        return got


def _apis(jira: FakeJira):
    return {a.key: a for a in make_apis(CONNS, jira)}


PROJECTS_A = [
    {"key": "ABC", "name": "Alpha", "archived": False},
    {"key": "OLD", "name": "Old one", "archived": True},
    {"key": "XYZ", "name": "Xylo"},
]
PROJECT_ABC = {
    "key": "ABC",
    "issueTypes": [
        {"id": "1", "name": "Defect", "subtask": False},
        {"id": "2", "name": "Sub-task", "subtask": True},
        {"id": "3", "name": "Drop", "subtask": False},
    ],
}


def test_declares_three_apis_with_their_params():
    apis = _apis(FakeJira({}))
    assert list(apis) == ["jira_instances", "jira_projects", "jira_issue_types"]
    assert apis["jira_instances"].params == ()
    assert apis["jira_projects"].params == (Param("jira", "Jira", kind="JIRA"),)
    assert apis["jira_issue_types"].params == (
        Param("jira", "Jira", kind="JIRA"),
        Param("project_key", "Jira Project Key"),
    )


def test_the_jira_list_is_the_configured_connections_without_a_call():
    jira = FakeJira({})
    assert _apis(jira)["jira_instances"].run({}, CTX) == [
        ("JIRA_A", "DS Jira"),
        ("JIRA_B", "MX Jira"),
    ]
    assert jira.calls == []


def test_projects_of_the_chosen_connection_leave_out_archived_ones():
    jira = FakeJira({"https://jira-a.example/rest/api/2/project": (200, PROJECTS_A)})
    got = _apis(jira)["jira_projects"].run({"jira": "JIRA_A"}, CTX)
    assert got == [("ABC", "ABC - Alpha"), ("XYZ", "XYZ - Xylo")]
    url, headers = jira.calls[0]
    assert headers["Authorization"] == "Bearer token-a"
    assert headers["Accept"] == "application/json"


def test_each_connection_uses_its_own_url_and_token():
    jira = FakeJira({"https://jira-b.example/rest/api/2/project": (200, [])})
    assert _apis(jira)["jira_projects"].run({"jira": "JIRA_B"}, CTX) == []
    assert jira.calls[0][1]["Authorization"] == "Bearer token-b"


def test_issue_types_of_the_project_leave_out_subtasks():
    jira = FakeJira({"https://jira-a.example/rest/api/2/project/ABC": (200, PROJECT_ABC)})
    got = _apis(jira)["jira_issue_types"].run({"jira": "JIRA_A", "project_key": "ABC"}, CTX)
    assert got == [("Defect", "Defect"), ("Drop", "Drop")]


def test_the_project_key_is_url_encoded():
    jira = FakeJira({})
    with pytest.raises(OptionApiError):
        _apis(jira)["jira_issue_types"].run({"jira": "JIRA_A", "project_key": "A/B?c"}, CTX)
    assert jira.calls[0][0] == "https://jira-a.example/rest/api/2/project/A%2FB%3Fc"


def test_an_unknown_connection_fails_without_a_call():
    jira = FakeJira({})
    with pytest.raises(OptionApiError) as e:
        _apis(jira)["jira_projects"].run({"jira": "JIRA_X"}, CTX)
    assert "JIRA_X" in str(e.value)
    assert e.value.connection is None
    assert jira.calls == []


def test_a_missing_project_fails_for_that_argument_only():
    jira = FakeJira({"https://jira-a.example/rest/api/2/project/NOPE": (404, {})})
    with pytest.raises(OptionApiError) as e:
        _apis(jira)["jira_issue_types"].run({"jira": "JIRA_A", "project_key": "NOPE"}, CTX)
    assert "NOPE" in str(e.value) and "DS Jira" in str(e.value)
    assert e.value.connection is None  # not remembered for the connection


def test_an_auth_failure_names_the_connection():
    jira = FakeJira({"https://jira-a.example/rest/api/2/project": (401, {})})
    with pytest.raises(OptionApiError) as e:
        _apis(jira)["jira_projects"].run({"jira": "JIRA_A"}, CTX)
    assert "DS Jira" in str(e.value) and "401" in str(e.value)


def test_a_timeout_or_unreachable_jira_is_a_connection_failure():
    for error in (TimeoutError("timed out"), OSError("connection refused")):
        jira = FakeJira({"https://jira-a.example/rest/api/2/project": error})
        with pytest.raises(OptionApiError) as e:
            _apis(jira)["jira_projects"].run({"jira": "JIRA_A"}, CTX)
        assert e.value.connection == "JIRA_A"
        assert "DS Jira" in str(e.value)


def test_an_unexpected_response_fails():
    jira = FakeJira({"https://jira-a.example/rest/api/2/project": (200, {"not": "a list"})})
    with pytest.raises(OptionApiError):
        _apis(jira)["jira_projects"].run({"jira": "JIRA_A"}, CTX)


def test_a_dot_project_key_fails_without_a_call():
    # "." and ".." survive URL encoding and would call another path of the same Jira.
    for key in (".", ".."):
        jira = FakeJira({})
        with pytest.raises(OptionApiError):
            _apis(jira)["jira_issue_types"].run({"jira": "JIRA_A", "project_key": key}, CTX)
        assert jira.calls == []


class _Server:
    """A local HTTP server: /moved redirects to /elsewhere, which records its headers."""

    def __enter__(self):
        import http.server
        import threading

        seen = self.seen = []

        class Handler(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path == "/moved":
                    self.send_response(302)
                    self.send_header("Location", "/elsewhere")
                    self.end_headers()
                    return
                seen.append(dict(self.headers))
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b"[]")

            def log_message(self, *args):
                pass

        self.httpd = http.server.HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.httpd.server_port}"
        return self

    def __exit__(self, *exc):
        self.httpd.shutdown()
        self.httpd.server_close()


def test_a_redirect_is_not_followed_so_the_token_stays_with_the_jira():
    from app.option_apis.jira import _get_json

    with _Server() as s:
        status, _ = _get_json(f"{s.url}/moved", {"Authorization": "Bearer token-a"})
        assert status == 302
        assert s.seen == []  # the token was not sent on
        assert _get_json(f"{s.url}/elsewhere", {})[0] == 200  # a plain call still works
