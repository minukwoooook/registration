"""Jira project admin plugin (spec.md → 플러그인 Action): mypermissions on Jira Server/DC."""

import pytest

from app.actions.jira_admin import make_plugin
from app.actions.registry import ActionContext, Param

CTX = ActionContext(project_code="PRJ1", revision="EVT1", item_name=None, user_id="pm01")


class FakeJira:
    def __init__(self, status: int, body: dict | None = None):
        self.status, self.body, self.calls = status, body or {}, []

    def __call__(self, url: str, headers: dict[str, str]) -> tuple[int, dict]:
        self.calls.append((url, headers))
        return self.status, self.body


def _perm(have: bool) -> dict:
    return {"permissions": {"ADMINISTER_PROJECTS": {"havePermission": have}}}


def test_declares_its_key_label_and_a_required_project_key():
    p = make_plugin("https://jira", "t", FakeJira(200, _perm(True)))
    assert p.key == "jira_project_admin"
    assert p.label == "Jira project admin check"
    assert p.params == (Param("project_key", "Jira project key"),)


def test_asks_mypermissions_for_the_project_with_the_bearer_token():
    jira = FakeJira(200, _perm(True))
    make_plugin("https://jira.example/", "secret", jira).run({"project_key": "ABC"}, CTX)
    url, headers = jira.calls[0]
    assert url == (
        "https://jira.example/rest/api/2/mypermissions"
        "?projectKey=ABC&permissions=ADMINISTER_PROJECTS"
    )
    assert headers["Authorization"] == "Bearer secret"


def test_the_project_key_is_url_encoded():
    jira = FakeJira(200, _perm(True))
    make_plugin("https://jira", "t", jira).run({"project_key": "A&B"}, CTX)
    assert "projectKey=A%26B&" in jira.calls[0][0]


def test_ok_when_the_account_administers_the_project():
    p = make_plugin("https://jira", "t", FakeJira(200, _perm(True)))
    assert p.run({"project_key": "ABC"}, CTX) == ("OK", "")


def test_fail_when_it_does_not():
    p = make_plugin("https://jira", "t", FakeJira(200, _perm(False)))
    status, message = p.run({"project_key": "ABC"}, CTX)
    assert status == "FAIL"
    assert "ABC" in message and "admin" in message


@pytest.mark.parametrize("code", [400, 404])
def test_fail_when_the_project_does_not_exist(code):
    p = make_plugin("https://jira", "t", FakeJira(code))
    assert p.run({"project_key": "NOPE"}, CTX) == ("FAIL", "Jira project not found: NOPE")


@pytest.mark.parametrize("code", [401, 403, 500])
def test_other_responses_raise_so_they_count_as_execution_errors(code):
    p = make_plugin("https://jira", "t", FakeJira(code))
    with pytest.raises(RuntimeError, match=str(code)):
        p.run({"project_key": "ABC"}, CTX)
