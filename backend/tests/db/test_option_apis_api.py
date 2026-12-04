"""Option APIs (spec.md → 옵션 API, P9zzh): the ADMIN list and test, Drafts, /runtime/options
and the save recheck, with the real Jira option APIs over a fake Jira HTTP."""

import pytest

from app.option_apis import jira
from app.option_apis.jira import JiraConnection
from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    create_system,
    publish_system,
    put_draft,
    register,
    section,
    text_input,
)

APIS = "/api/v1/admin/option-apis"
RT = "/api/v1/runtime"
REG = "/api/v1/registrations"

CONNS = [
    JiraConnection("T_A", "Test Jira A", "https://a.test", "secret-token-a"),
    JiraConnection("T_B", "Test Jira B", "https://b.test", "secret-token-b"),
]


class FakeJira:
    """Jira A has ABC and XYZ; Jira B has 1,500 projects; `down` connections time out.
    Each call records the request pool's busy connections (the call must not hold one)."""

    def __init__(self, app):
        self.app = app
        self.calls: list[str] = []
        self.busy: list[int] = []
        self.down: set[str] = set()

    def __call__(self, url: str, headers: dict[str, str]):
        self.calls.append(url)
        self.busy.append(self.app.state.pool.busy)
        host = url.split("/")[2]
        if host in self.down:
            raise TimeoutError("timed out")
        path = url.split(host, 1)[1]
        if host == "a.test" and path == "/rest/api/2/project":
            return 200, [{"key": "ABC", "name": "Alpha"}, {"key": "XYZ", "name": "Xylo"}]
        if host == "b.test" and path == "/rest/api/2/project":
            return 200, [{"key": f"P{i:04}", "name": f"Project {i}"} for i in range(1500)]
        if path.startswith("/rest/api/2/project/"):
            key = path.rsplit("/", 1)[1]
            if key == "NOPE":
                return 404, {}
            types = [
                {"name": f"{key}-Defect", "subtask": False},
                {"name": "Drop", "subtask": False},
            ]
            return 200, {"key": key, "issueTypes": [*types, {"name": "Sub", "subtask": True}]}
        return 404, {}


@pytest.fixture
def fake(api):
    f = FakeJira(api.app)
    jira.register(CONNS, f)  # after create_app, which registered the local fakes
    return f


def api_input(key, api_key, *params, type="DROPDOWN", multi=False):
    attrs = [
        {"key": "option_source", "values": ["API"]},
        {"key": "option_api_key", "values": [api_key]},
        *[{"key": f"option_api_param.{n}", "values": [v]} for n, v in params],
    ]
    if multi:
        attrs.append({"key": "multi_yn", "values": ["Y"]})
    return {"inputKey": key, "type": type, "label": key, "attrs": attrs}


def chain(prefix=""):
    """Jira list → Project → Issue Types (multi Button), each reading the one before."""
    j, p, t = f"{prefix}jira", f"{prefix}proj", f"{prefix}types"
    return [
        api_input(j, "jira_instances"),
        api_input(p, "jira_projects", ("jira", f"{{{{in.{j}}}}}")),
        api_input(
            t,
            "jira_issue_types",
            ("jira", f"{{{{in.{j}}}}}"),
            ("project_key", f"{{{{in.{p}}}}}"),
            type="BUTTON",
            multi=True,
        ),
    ]


@pytest.fixture
def project(api):
    p = create_project(api, "PRJ7", "Seven")
    return {"id": p["id"], "rev": add_revision(api, p["id"], "EVT1")["id"]}


@pytest.fixture
def system(api, fake):
    s = publish_system(
        api,
        "JIR",
        "PR",
        section(
            "common",
            *chain(),
            text_input("memo"),
            api_input("fixed", "jira_projects", ("jira", "T_B")),
        ),
        section("ud", *chain("i_"), subcat="USER_DEFINED"),
    )
    return {"id": s["id"], "version": s["latestVersionId"]}


def _rt(system, project, key, common=None, item=None, item_values=None):
    return {
        "systemId": system["id"],
        "versionId": system["version"],
        "projectId": project["id"],
        "revisionId": project["rev"],
        "inputKey": key,
        "item": item,
        "formValues": {"common": common or {}, "item": item_values or {}},
    }


def _options(api, body):
    return api.post(f"{RT}/options", json=body, headers=PM)


def change(key, values, item=None, **kw):
    return {"inputKey": key, "item": item, "values": values, **kw}


def _save(api, reg_id, *changes, **extra):
    return api.patch(f"{REG}/{reg_id}/values", json={"changes": list(changes), **extra}, headers=PM)


# --- ADMIN list ------------------------------------------------------------------------------


def test_lists_the_option_apis_and_the_jira_connections(api, fake):
    r = api.get(APIS, headers=ADMIN)
    assert r.status_code == 200, r.json()
    body = r.json()
    assert [a["key"] for a in body["apis"]] == [
        "jira_instances",
        "jira_projects",
        "jira_issue_types",
    ]
    assert body["apis"][2]["params"] == [
        {"name": "jira", "label": "Jira", "required": True, "kind": "JIRA"},
        {"name": "project_key", "label": "Jira Project Key", "required": True, "kind": "TEXT"},
    ]
    assert body["jiraInstances"] == [
        {"key": "T_A", "name": "Test Jira A"},
        {"key": "T_B", "name": "Test Jira B"},
    ]
    assert "secret-token" not in r.text and "a.test" not in r.text  # no token or address


def test_the_list_and_the_test_are_admin_only(api, fake):
    assert api.get(APIS, headers=PM).status_code == 403
    r = api.post(f"{APIS}/test", json={"apiKey": "jira_instances", "params": {}}, headers=PM)
    assert r.status_code == 403


@pytest.mark.parametrize("headers", [{}, {"X-User-Id": "ghost"}])
def test_the_list_the_test_and_runtime_options_need_a_known_user(api, fake, headers):
    assert api.get(APIS, headers=headers).status_code == 401
    body = {"apiKey": "jira_instances", "params": {}}
    assert api.post(f"{APIS}/test", json=body, headers=headers).status_code == 401
    r = api.post(f"{RT}/options", json={"systemId": 1, "inputKey": "x"}, headers=headers)
    assert r.status_code == 401
    assert fake.calls == []


def test_without_dev_fakes_or_jira_settings_there_is_no_option_api(admin_conn, monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import create_app
    from tests.db.helpers import add_user, make_settings

    monkeypatch.delenv("JIRA_INSTANCES", raising=False)
    add_user(admin_conn, "adm01", "DESIGN_SYS", admin=True)
    settings = make_settings().model_copy(update={"dev_plugins_enabled": False})
    with TestClient(create_app(settings)) as client:
        r = client.get(APIS, headers=ADMIN)
        assert r.json() == {"apis": [], "jiraInstances": []}
        s = create_system(client, "JN", "PR")
        bad = api_input("proj", "jira_projects", ("jira", "DEV_A"))
        r = put_draft(client, s["id"], section("common", bad))
        assert r.status_code == 400
        assert [(f["reason"], f["detail"]) for f in r.json()["fields"]] == [
            ("BAD_VALUE", "option_api_key"),
            ("UNKNOWN_ATTR", "option_api_param.jira"),  # no API, so no params either
        ]


# --- ADMIN test (S8 preview) -----------------------------------------------------------------


def test_the_admin_test_runs_an_option_api_with_the_given_params(api, fake):
    r = api.post(
        f"{APIS}/test",
        json={"apiKey": "jira_issue_types", "params": {"jira": "T_A", "project_key": "ABC"}},
        headers=ADMIN,
    )
    assert r.status_code == 200, r.json()
    assert r.json() == {
        "options": [
            {"value": "ABC-Defect", "label": "ABC-Defect"},
            {"value": "Drop", "label": "Drop"},
        ],
        "truncated": False,
    }
    assert fake.busy == [0]  # the connection went back to the pool before the call


@pytest.mark.parametrize(
    ("body", "reason", "detail"),
    [
        ({"apiKey": "nope", "params": {}}, "BAD_VALUE", "option_api_key"),
        (
            {"apiKey": "jira_projects", "params": {"jira": "T_A", "x": "1"}},
            "UNKNOWN_ATTR",
            "option_api_param.x",
        ),
        ({"apiKey": "jira_projects", "params": {}}, "MISSING_ATTR", "option_api_param.jira"),
        (
            {"apiKey": "jira_projects", "params": {"jira": "T_X"}},
            "BAD_VALUE",
            "option_api_param.jira",
        ),
    ],
)
def test_the_admin_test_checks_the_api_and_params_like_a_draft(api, fake, body, reason, detail):
    r = api.post(f"{APIS}/test", json=body, headers=ADMIN)
    assert r.status_code == 400
    assert [(f["reason"], f["detail"]) for f in r.json()["fields"]] == [(reason, detail)]
    assert fake.calls == []


def test_the_admin_test_reports_a_failing_call_as_502(api, fake):
    fake.down.add("a.test")
    r = api.post(
        f"{APIS}/test", json={"apiKey": "jira_projects", "params": {"jira": "T_A"}}, headers=ADMIN
    )
    assert r.status_code == 502
    assert r.json()["code"] == "OPTION_API_FAILED"
    assert "Test Jira A" in r.json()["message"]


# --- Draft -----------------------------------------------------------------------------------


def test_a_jira_param_referring_to_a_text_input_is_a_rule_violation(api, fake):
    s = create_system(api, "JX", "PR")
    bad = api_input("proj", "jira_projects", ("jira", "{{in.jira}}"))
    r = put_draft(api, s["id"], section("common", text_input("jira"), bad))
    assert r.status_code == 409
    assert r.json()["fields"] == [
        {
            "sectionKey": "common",
            "inputKey": "proj",
            "reason": "JIRA_REF_NOT_LIST",
            "detail": "in_jira",
        }
    ]


def test_the_form_lists_what_each_api_input_depends_on(api, system, project):
    reg = register(api, system["id"], project["id"], project["rev"])
    form = api.get(f"{REG}/{reg['id']}/form", headers=PM).json()
    inputs = {i["inputKey"]: i for s in form["sections"] for i in s["inputs"]}
    assert inputs["jira"]["dependsOn"] == []
    assert inputs["proj"]["dependsOn"] == ["jira"]
    assert inputs["types"]["dependsOn"] == ["jira", "proj"]
    assert inputs["fixed"]["dependsOn"] == []


# --- /runtime/options ------------------------------------------------------------------------


def test_options_follow_the_chain_of_screen_values(api, system, project, fake):
    r = _options(api, _rt(system, project, "jira"))
    assert r.json()["options"] == [
        {"value": "T_A", "label": "Test Jira A"},
        {"value": "T_B", "label": "Test Jira B"},
    ]
    r = _options(api, _rt(system, project, "proj", {"jira": "T_A"}))
    assert r.json() == {
        "options": [
            {"value": "ABC", "label": "ABC - Alpha"},
            {"value": "XYZ", "label": "XYZ - Xylo"},
        ],
        "truncated": False,
    }
    r = _options(api, _rt(system, project, "types", {"jira": "T_A", "proj": "XYZ"}))
    assert [o["value"] for o in r.json()["options"]] == ["XYZ-Defect", "Drop"]
    assert fake.busy == [0, 0]  # read from other Inputs, still called without a connection


def test_options_need_the_referenced_inputs(api, system, project):
    r = _options(api, _rt(system, project, "types", {"jira": "T_A"}))
    assert r.status_code == 400
    assert r.json()["fields"] == [{"inputKey": "proj", "item": None, "reason": "INPUT_EMPTY"}]


def test_a_fixed_jira_needs_no_screen_value_and_has_no_row_limit(api, system, project, fake):
    r = _options(api, _rt(system, project, "fixed"))
    assert r.status_code == 200, r.json()
    assert len(r.json()["options"]) == 1500
    assert r.json()["truncated"] is False
    assert fake.busy == [0]


def test_each_item_reads_its_own_jira(api, system, project, fake):
    for item, conn, first in (("CPU", "T_A", "ABC"), ("GPU", "T_B", "P0000")):
        body = _rt(system, project, "i_proj", item=item, item_values={"i_jira": conn})
        assert _options(api, body).json()["options"][0]["value"] == first


def test_a_failing_option_api_is_502_with_the_jira_name(api, system, project, fake):
    fake.down.add("a.test")
    r = _options(api, _rt(system, project, "proj", {"jira": "T_A"}))
    assert r.status_code == 502
    assert r.json()["code"] == "OPTION_API_FAILED"
    assert "Test Jira A" in r.json()["message"]


def test_a_missing_project_is_502_naming_it(api, system, project, fake):
    r = _options(api, _rt(system, project, "types", {"jira": "T_A", "proj": "NOPE"}))
    assert r.status_code == 502
    assert "NOPE" in r.json()["message"]


# --- save recheck ----------------------------------------------------------------------------


@pytest.fixture
def reg(api, system, project):
    return register(api, system["id"], project["id"], project["rev"])


def _chain_values(prefix="", item=None, jira_key="T_A", proj="ABC", types=("Drop",)):
    return [
        change(f"{prefix}jira", [jira_key], item),
        change(f"{prefix}proj", [proj], item),
        change(f"{prefix}types", list(types), item),
    ]


def test_valid_values_save_and_an_unlisted_value_is_rejected(api, reg, fake):
    assert _save(api, reg["id"], *_chain_values()).status_code == 200
    r = _save(api, reg["id"], change("proj", ["QQQ"]))
    assert r.status_code == 400
    assert r.json()["fields"] == [{"inputKey": "proj", "item": None, "reason": "NOT_IN_OPTIONS"}]


def test_changing_the_project_rechecks_the_issue_types(api, reg, fake):
    assert _save(api, reg["id"], *_chain_values(types=("ABC-Defect",))).status_code == 200
    r = _save(api, reg["id"], change("proj", ["XYZ"]))
    assert r.status_code == 400
    assert r.json()["fields"] == [{"inputKey": "types", "item": None, "reason": "NOT_IN_OPTIONS"}]
    assert (
        _save(api, reg["id"], change("proj", ["XYZ"]), change("types", ["Drop"])).status_code == 200
    )


def test_a_save_that_touches_no_api_cell_or_its_references_calls_nothing(api, reg, fake):
    assert _save(api, reg["id"], *_chain_values()).status_code == 200
    fake.calls.clear()
    fake.down.update({"a.test", "b.test"})
    assert _save(api, reg["id"], change("memo", ["x"])).status_code == 200
    assert fake.calls == []


def test_a_failing_call_blocks_the_save_and_saves_nothing(api, reg, fake):
    fake.down.add("a.test")
    r = _save(api, reg["id"], change("memo", ["x"]), *_chain_values())
    assert r.status_code == 400
    assert {f["reason"] for f in r.json()["fields"]} == {"OPTIONS_UNAVAILABLE"}
    form = api.get(f"{REG}/{reg['id']}/form", headers=PM).json()
    assert all(v["inputKey"] != "memo" for v in form["values"])


def test_clearing_values_and_removing_an_item_save_while_jira_is_down(api, reg, fake):
    item = [{"sectionKey": "ud", "name": "CPU"}]
    r = _save(api, reg["id"], *_chain_values(), *_chain_values("i_", "CPU"), itemsAdded=item)
    assert r.status_code == 200, r.json()
    fake.down.update({"a.test", "b.test"})
    fake.calls.clear()
    assert _save(api, reg["id"], change("types", []), change("proj", [])).status_code == 200
    assert _save(api, reg["id"], itemsRemoved=item).status_code == 200
    assert fake.calls == []


def test_the_same_arguments_are_called_once_per_save(api, reg, fake):
    items = [{"sectionKey": "ud", "name": n} for n in ("CPU", "GPU", "NPU")]
    values = [c for n in ("CPU", "GPU", "NPU") for c in _chain_values("i_", n)]
    fake.calls.clear()
    assert _save(api, reg["id"], *values, itemsAdded=items).status_code == 200
    # Three Items with the same Jira and Project: one project list and one project call.
    assert sorted(fake.calls) == [
        "https://a.test/rest/api/2/project",
        "https://a.test/rest/api/2/project/ABC",
    ]


def test_a_failed_connection_is_not_called_again_in_the_same_save(api, reg, fake):
    items = [{"sectionKey": "ud", "name": n} for n in ("CPU", "GPU")]
    values = _chain_values("i_", "CPU", proj="ABC") + _chain_values("i_", "GPU", proj="XYZ")
    fake.down.add("a.test")
    r = _save(api, reg["id"], *values, itemsAdded=items)
    assert r.status_code == 400
    assert len(fake.calls) == 1  # the first timeout; the rest of Jira A is not called
    fields = r.json()["fields"]
    assert {f["reason"] for f in fields} == {"OPTIONS_UNAVAILABLE"}
    assert {f["item"] for f in fields} == {"CPU", "GPU"}
    assert all("Test Jira A" in f["detail"] for f in fields)  # names the failing Jira


def test_copying_values_is_blocked_while_jira_is_down(api, reg, fake):
    fake.down.add("a.test")
    copied = [{**c, "source": "COPY"} for c in _chain_values()]
    r = _save(api, reg["id"], *copied)
    assert r.status_code == 400
    assert {f["reason"] for f in r.json()["fields"]} == {"OPTIONS_UNAVAILABLE"}
