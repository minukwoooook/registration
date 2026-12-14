"""Calling option APIs (spec.md → 옵션 API, 저장과 동시 편집): the Jira connections from the
environment, and one save's calls (same arguments once, a failed connection not called again)."""

import pytest

from app.api.errors import ApiError
from app.option_apis import registry
from app.option_apis.jira import JiraConnection, connections_from_env
from app.option_apis.registry import OptionApi, OptionApiError, OptionContext, Param
from app.services.runtime import ApiCall, OptionApiCalls

CTX = OptionContext(project_code="PRJ1", revision=None)


# --- connections from the environment ----------------------------------------------------------


def test_reads_each_listed_connection():
    env = {
        "JIRA_INSTANCES": "JIRA_A, JIRA_B",
        "JIRA_A_URL": "https://a",
        "JIRA_A_NAME": "DS Jira",
        "JIRA_A_TOKEN": "ta",
        "JIRA_B_URL": "https://b",
        "JIRA_B_TOKEN": "tb",
    }
    assert connections_from_env(env) == [
        JiraConnection("JIRA_A", "DS Jira", "https://a", "ta"),
        JiraConnection("JIRA_B", "JIRA_B", "https://b", "tb"),  # the key when no name is set
    ]


def test_no_list_means_no_connections():
    assert connections_from_env({}) == []
    assert connections_from_env({"JIRA_INSTANCES": " "}) == []


def test_a_listed_connection_without_url_or_token_stops_the_start():
    with pytest.raises(ValueError, match="JIRA_A_TOKEN"):
        connections_from_env({"JIRA_INSTANCES": "JIRA_A", "JIRA_A_URL": "https://a"})
    with pytest.raises(ValueError, match="JIRA_B_URL"):
        connections_from_env({"JIRA_INSTANCES": "JIRA_B", "JIRA_B_TOKEN": "t"})


# --- one save's calls ------------------------------------------------------------------------


class Counting:
    """A fake option API: `fail` maps an argument to the error it raises."""

    def __init__(self, fail: dict | None = None):
        self.calls: list[dict] = []
        self.fail = fail or {}

    def __call__(self, params: dict[str, str], ctx: OptionContext):
        self.calls.append(dict(params))
        if params.get("project_key") in self.fail:
            raise self.fail[params["project_key"]]
        return [(params.get("project_key", ""), "label")]


@pytest.fixture
def fake():
    run = Counting(
        {
            "DOWN": OptionApiError("DS Jira timed out", connection="JIRA_A"),
            "NOPE": OptionApiError("Jira project not found: NOPE"),
        }
    )
    registry.clear()
    registry.register(
        OptionApi(
            "t_types", "types", (Param("jira", "Jira", kind="JIRA"), Param("project_key", "P")), run
        )
    )
    yield run
    registry.clear()


def _call(project: str, jira: str = "JIRA_A") -> ApiCall:
    return ApiCall("t_types", (("jira", jira), ("project_key", project)), CTX)


def test_the_same_arguments_are_called_once(fake):
    calls = OptionApiCalls()
    assert calls.run(_call("ABC")) == [("ABC", "label")]
    assert calls.run(_call("ABC")) == [("ABC", "label")]
    calls.run(_call("XYZ"))
    assert [c["project_key"] for c in fake.calls] == ["ABC", "XYZ"]


def test_a_failed_connection_is_not_called_again_in_the_same_save(fake):
    calls = OptionApiCalls()
    with pytest.raises(ApiError) as e:
        calls.run(_call("DOWN"))
    assert (e.value.status, e.value.code) == (502, "OPTION_API_FAILED")
    with pytest.raises(ApiError):
        calls.run(_call("ABC"))  # same connection: not called
    calls.run(_call("ABC", jira="JIRA_B"))  # another connection still is
    assert [(c["jira"], c["project_key"]) for c in fake.calls] == [
        ("JIRA_A", "DOWN"),
        ("JIRA_B", "ABC"),
    ]


def test_an_argument_failure_does_not_block_the_connection(fake):
    calls = OptionApiCalls()
    with pytest.raises(ApiError) as e:
        calls.run(_call("NOPE"))
    assert "NOPE" in e.value.message
    assert calls.run(_call("ABC")) == [("ABC", "label")]


def test_an_unexpected_exception_is_an_option_api_failure(fake):
    fake.fail["BOOM"] = RuntimeError("bad json")
    with pytest.raises(ApiError) as e:
        OptionApiCalls().run(_call("BOOM"))
    assert e.value.code == "OPTION_API_FAILED"


def test_an_unregistered_option_api_fails():
    registry.clear()
    with pytest.raises(ApiError) as e:
        OptionApiCalls().run(ApiCall("gone", (), CTX))
    assert e.value.code == "OPTION_API_FAILED"


def test_a_failed_call_is_logged(fake, caplog):
    """The screen shows only the failure text; the log keeps which API and why."""
    fake.fail["BOOM"] = RuntimeError("bad json")
    calls = OptionApiCalls()
    with pytest.raises(ApiError):
        calls.run(_call("DOWN"))
    with pytest.raises(ApiError):
        calls.run(_call("BOOM", jira="JIRA_B"))
    warnings = [r for r in caplog.records if r.name == "app.services.runtime"]
    assert [r.levelname for r in warnings] == ["WARNING", "WARNING"]
    assert "t_types" in warnings[0].getMessage() and "DS Jira timed out" in warnings[0].getMessage()
    assert warnings[1].exc_info and "bad json" in str(warnings[1].exc_info[1])
