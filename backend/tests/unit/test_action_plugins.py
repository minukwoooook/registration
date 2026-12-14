"""Checkbox plugin Actions: registry, {{in.<key>}} templates, the local fake plugin (ADR-0014)."""

import pytest

from app.actions import registry
from app.actions.dev_fake import DEV_PREFIX
from app.actions.registry import ActionContext, Param, Plugin
from app.actions.templates import render, template_keys
from app.models.systems import AttrDef, InputDef, InputType
from app.services.runtime import _plugin_action

CTX = ActionContext(project_code="PRJ1", revision="EVT1", item_name=None, user_id="pm01")


@pytest.fixture(autouse=True)
def _empty_registry():
    registry.clear()
    yield
    registry.clear()


def test_template_keys_in_first_use_order_without_duplicates():
    assert template_keys("{{in.jira_key}}/{{ in.path }}-{{in.jira_key}}") == ["jira_key", "path"]


def test_text_without_templates_has_no_keys():
    assert template_keys("fixed text {not a template}") == []


def test_render_replaces_each_template_with_its_value():
    assert render("{{in.a}}-{{ in.b }}", {"a": "X", "b": "Y"}) == "X-Y"


def test_render_uses_empty_text_for_a_missing_value():
    assert render("[{{in.a}}]", {}) == "[]"


def test_registered_plugins_are_found_by_key():
    p = Plugin("echo", "Echo", (Param("v", "V"),), lambda params, ctx: ("OK", params["v"]))
    registry.register(p)
    assert registry.get("echo") is p
    assert registry.get("nope") is None
    assert registry.all_plugins() == [p]


def test_a_param_is_required_unless_said_otherwise():
    assert Param("v", "V").required
    assert not Param("v", "V", required=False).required


def test_dev_prefix_is_ok_when_the_value_starts_with_the_prefix():
    assert DEV_PREFIX.run({"value": "OK-1"}, CTX) == ("OK", "Verified")
    assert DEV_PREFIX.run({"value": "AB-1", "prefix": "AB"}, CTX)[0] == "OK"


def test_dev_prefix_fails_otherwise():
    status, message = DEV_PREFIX.run({"value": "NO-1"}, CTX)
    assert status == "FAIL"
    assert "OK" in message


def test_dev_prefix_raises_for_error_so_execution_errors_can_be_tested():
    with pytest.raises(RuntimeError):
        DEV_PREFIX.run({"value": "ERROR"}, CTX)


def test_a_failing_plugin_is_an_execution_error_and_is_logged(caplog):
    def boom(params, ctx):
        raise RuntimeError("jira down")

    registry.register(Plugin("t_boom", "Boom", (), boom))
    inp = InputDef(
        input_key="chk",
        type=InputType.CHECKBOX,
        label="Check",
        attrs=[AttrDef(key="action_key", values=["t_boom"])],
    )
    b = {"project_code": "P1", "revision": "EVT0"}
    assert _plugin_action(inp, b, None, "pm01") == ("ERROR", "Plugin failed: jira down")
    (rec,) = [r for r in caplog.records if r.name == "app.services.runtime"]
    assert rec.levelname == "WARNING" and "t_boom" in rec.getMessage()
    assert rec.exc_info and "jira down" in str(rec.exc_info[1])
