"""GET /admin/action-plugins and plugin Checkboxes in a Draft (spec.md → 플러그인 Action)."""

from fastapi.testclient import TestClient

from app.main import create_app
from tests.db.helpers import ADMIN, PM, create_system, make_settings, put_draft, section, text_input

PLUGINS = "/api/v1/admin/action-plugins"


def _client(enabled: bool) -> TestClient:
    return TestClient(
        create_app(make_settings().model_copy(update={"dev_plugins_enabled": enabled}))
    )


def plugin_checkbox(key: str, *params: tuple[str, str], plugin: str = "dev_prefix") -> dict:
    attrs = [
        {"key": "action_type", "values": ["PLUGIN"]},
        {"key": "action_key", "values": [plugin]},
        *[{"key": f"action_param.{n}", "values": [v]} for n, v in params],
    ]
    return {"inputKey": key, "type": "CHECKBOX", "label": key, "attrs": attrs}


def test_lists_the_fake_plugin_with_its_params_only_when_enabled(admin_conn, api):
    with _client(True) as c:
        r = c.get(PLUGINS, headers=ADMIN)
        assert r.status_code == 200
        assert r.json() == [
            {
                "key": "dev_prefix",
                "label": "(local) prefix check",
                "params": [
                    {"name": "value", "label": "Value to check", "required": True},
                    {"name": "prefix", "label": "Prefix", "required": False},
                ],
            }
        ]
    with _client(False) as c:
        assert c.get(PLUGINS, headers=ADMIN).json() == []


def test_lists_the_jira_plugin_only_when_jira_is_configured(admin_conn, api):
    jira = {"dev_plugins_enabled": False, "jira_base_url": "https://jira", "jira_token": "t"}
    with TestClient(create_app(make_settings().model_copy(update=jira))) as c:
        assert c.get(PLUGINS, headers=ADMIN).json() == [
            {
                "key": "jira_project_admin",
                "label": "Jira project admin check",
                "params": [{"name": "project_key", "label": "Jira project key", "required": True}],
            }
        ]
    with _client(False) as c:
        assert c.get(PLUGINS, headers=ADMIN).json() == []


def test_only_admin(api):
    assert api.get(PLUGINS, headers=PM).status_code == 403


def test_a_draft_uses_the_plugin_params_it_declares(api):
    s = create_system(api, "PLG", "PR")
    ok = plugin_checkbox("perm_ok", ("value", "{{in.jira_key}}"))
    r = put_draft(api, s["id"], section("common", text_input("jira_key"), ok))
    assert r.status_code == 200, r.json()

    typo = plugin_checkbox("perm_ok", ("value", "x"), ("valeu", "y"))
    r = put_draft(api, s["id"], section("common", typo))
    assert r.status_code == 400
    assert r.json()["fields"][0]["detail"] == "action_param.valeu"


def test_a_draft_with_an_unregistered_plugin_is_rejected(api):
    s = create_system(api, "PLG", "PR")
    r = put_draft(api, s["id"], section("common", plugin_checkbox("ok", plugin="jira")))
    assert r.status_code == 400
    assert r.json()["fields"][0]["reason"] == "BAD_VALUE"
