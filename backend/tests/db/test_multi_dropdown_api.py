"""Multi-select Dropdown (P9zzi): it follows the multi-select Button rules for saving, defaults
and links (spec.md → Input 타입, 다중 선택 값의 순서, 값의 출처와 기본값, 선행 Input 연결), and
a multi-select change that would break another System's link is refused (spec.md → 선후행 관계).
"""

import pytest

from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    create_query,
    publish_system,
    put_draft,
    register,
    section,
    text_input,
)
from tests.db.test_option_apis_api import api_input, fake  # noqa: F401 (fixture)

REG = "/api/v1/registrations"
SYS = "/api/v1/admin/systems"


def static(key, type_="DROPDOWN", *, multi=False, default=None, options=("A", "B", "C")):
    attrs = [{"key": "option_source", "values": ["STATIC"]}]
    if multi:
        attrs.append({"key": "multi_yn", "values": ["Y"]})
    if default:
        attrs += [
            {"key": "default_source", "values": ["STATIC"]},
            {"key": "default_value", "values": list(default)},
        ]
    return {
        "inputKey": key,
        "type": type_,
        "label": key,
        "attrs": attrs,
        "options": [{"value": o, "label": o.lower()} for o in options],
    }


def query_dropdown(key, query_id, *, multi=True, default_query=None):
    attrs = [
        {"key": "option_source", "values": ["QUERY"]},
        {"key": "option_query_id", "values": [str(query_id)]},
    ]
    if multi:
        attrs.append({"key": "multi_yn", "values": ["Y"]})
    if default_query:
        attrs += [
            {"key": "default_source", "values": ["QUERY"]},
            {"key": "default_query_id", "values": [str(default_query)]},
        ]
    return {"inputKey": key, "type": "DROPDOWN", "label": key, "attrs": attrs}


def link(system, source, mode="LINK"):
    return {"mode": mode, "systemCode": system, "inputKey": source}


@pytest.fixture
def project(api):
    p = create_project(api, "PRJ8", "Eight")
    return {"id": p["id"], "rev": add_revision(api, p["id"], "EVT1")["id"]}


def save(api, reg_id, key, values, item=None):
    return api.patch(
        f"{REG}/{reg_id}/values",
        json={"changes": [{"inputKey": key, "item": item, "values": values}]},
        headers=PM,
    )


def cell(api, reg_id, key, item=None):
    form = api.get(f"{REG}/{reg_id}/form", headers=PM).json()
    v = next((v for v in form["values"] if v["inputKey"] == key and v["item"] == item), None)
    return v and v["values"]


def preds(api, system_id, *pred_ids):
    r = api.put(
        f"{SYS}/{system_id}/predecessors", json={"systemIds": list(pred_ids)}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()


def publish(api, system_id):
    return api.post(f"{SYS}/{system_id}/draft/publish", json={}, headers=ADMIN)


def new_system(api, code, scope="PR"):
    body = {"systemCode": code, "systemName": code, "scope": scope, "systemGroup": "Core"}
    r = api.post(SYS, json=body, headers=ADMIN)
    assert r.status_code == 201, r.json()
    return r.json()


def draft(api, system_id, *inputs):
    """Save a Draft with one common Section (creating the Draft of a published System first)."""
    api.post(f"{SYS}/{system_id}/draft", headers=ADMIN)
    return put_draft(api, system_id, section("common", *inputs))


# --- the attribute ---------------------------------------------------------------------------


def test_the_dropdown_has_the_multi_switch(api):
    defs = api.get("/api/v1/lookups", headers=PM).json()["inputTypeAttrDefs"]
    by_key = {(d["inputType"], d["attrKey"]): d for d in defs}
    assert by_key[("DROPDOWN", "multi_yn")]["label"] == "여러 개 선택 허용"
    assert by_key[("DROPDOWN", "default_value")]["multi"] is True


# --- saving (결정 2, 3) ------------------------------------------------------------------------


def test_a_static_multi_dropdown_saves_in_the_option_order(api, project):
    s = publish_system(api, "MDS", "PR", section("common", static("tags", multi=True)))
    r = register(api, s["id"], project["id"], project["rev"])
    assert save(api, r["id"], "tags", ["C", "A"]).status_code == 200
    assert cell(api, r["id"], "tags") == ["A", "C"]


def test_a_single_dropdown_still_takes_one_value(api, project):
    s = publish_system(api, "SDS", "PR", section("common", static("pick")))
    r = register(api, s["id"], project["id"], project["rev"])
    got = save(api, r["id"], "pick", ["A", "B"])
    assert (got.status_code, got.json()["fields"]) == (
        400,
        [{"inputKey": "pick", "item": None, "reason": "MULTI_NOT_ALLOWED"}],
    )


@pytest.fixture
def abc_query(api):
    return create_query(
        api, "OPTION", "SELECT CHR(64 + LEVEL) VALUE, 'x' LABEL FROM DUAL CONNECT BY LEVEL <= 3"
    )


def test_a_query_multi_dropdown_keeps_the_chosen_order_and_rechecks_every_value(
    api, project, abc_query
):
    s = publish_system(api, "MDQ", "PR", section("common", query_dropdown("tags", abc_query)))
    r = register(api, s["id"], project["id"], project["rev"])
    assert save(api, r["id"], "tags", ["C", "A"]).status_code == 200
    assert cell(api, r["id"], "tags") == ["C", "A"]
    got = save(api, r["id"], "tags", ["B", "Z"])
    assert (got.status_code, got.json()["fields"]) == (
        400,
        [{"inputKey": "tags", "item": None, "reason": "NOT_IN_OPTIONS"}],
    )
    assert cell(api, r["id"], "tags") == ["C", "A"]


def test_an_option_api_multi_dropdown_keeps_the_chosen_order(api, project, fake):  # noqa: F811
    types = api_input(
        "types", "jira_issue_types", ("jira", "T_A"), ("project_key", "ABC"), multi=True
    )
    s = publish_system(api, "MDA", "PR", section("common", types))
    r = register(api, s["id"], project["id"], project["rev"])
    assert save(api, r["id"], "types", ["Drop", "ABC-Defect"]).status_code == 200
    assert cell(api, r["id"], "types") == ["Drop", "ABC-Defect"]


# --- defaults (결정 6) -------------------------------------------------------------------------


def test_a_multi_dropdown_takes_several_fixed_defaults_in_the_option_order(api, project):
    inp = static("tags", multi=True, default=("C", "A"))
    s = publish_system(api, "MDD", "PR", section("common", inp))
    r = register(api, s["id"], project["id"], project["rev"])
    assert cell(api, r["id"], "tags") == ["A", "C"]


def test_a_single_dropdown_with_several_fixed_defaults_is_refused(api):
    s = new_system(api, "SDD")
    got = put_draft(api, s["id"], section("common", static("pick", default=("A", "B"))))
    assert got.status_code == 400, got.json()
    assert {(f["inputKey"], f["reason"], f["detail"]) for f in got.json()["fields"]} == {
        ("pick", "MULTI_NOT_ALLOWED", "default_value")
    }


def test_a_multi_dropdown_default_query_fills_every_row(api, project, abc_query):
    rows = create_query(
        api, "DEFAULT", "SELECT 'C' VALUE FROM DUAL UNION ALL SELECT 'A' VALUE FROM DUAL"
    )
    many = query_dropdown("tags", abc_query, default_query=rows)
    one = {**query_dropdown("pick", abc_query, multi=False, default_query=rows)}
    s = publish_system(api, "MDDQ", "PR", section("common", many, one))
    r = register(api, s["id"], project["id"], project["rev"])
    assert cell(api, r["id"], "tags") == ["C", "A"]
    assert cell(api, r["id"], "pick") == ["C"]


# --- links (결정 5) ----------------------------------------------------------------------------


def test_a_multi_dropdown_link_copies_every_value_in_order(api, project):
    z = publish_system(api, "MZ", "P", section("common", static("tags", multi=True)))
    a = new_system(api, "MA")
    preds(api, a["id"], z["id"])
    target = {**static("tags_copy", multi=True), "reuse": link("MZ", "tags")}
    assert draft(api, a["id"], target).status_code == 200
    assert publish(api, a["id"]).status_code == 200
    zr = register(api, z["id"], project["id"])
    assert save(api, zr["id"], "tags", ["C", "B"]).status_code == 200
    ar = register(api, a["id"], project["id"], project["rev"])
    assert cell(api, ar["id"], "tags_copy") == ["B", "C"]


def test_a_text_cannot_take_a_multi_dropdown(api):
    z = publish_system(api, "TZ", "P", section("common", static("tags", multi=True)))
    a = new_system(api, "TA")
    preds(api, a["id"], z["id"])
    got = draft(api, a["id"], text_input("t", reuse=link("TZ", "tags")))
    assert got.status_code == 409, got.json()
    assert [(f["reason"], f["detail"]) for f in got.json()["fields"]] == [
        ("LINK_TYPE_MISMATCH", "TZ.tags")
    ]


# --- 결정 9: a change that breaks another System's link ---------------------------------------


@pytest.fixture
def linked(api):
    """Z's single Button `pick` and single Dropdown `dd` are read by A's published version:
    Text `t` links `pick`, Dropdown `d2` prefills from `dd`."""
    z = publish_system(api, "LZ", "P", section("common", static("pick", "BUTTON"), static("dd")))
    a = new_system(api, "LA")
    preds(api, a["id"], z["id"])
    d2 = {**static("d2"), "reuse": link("LZ", "dd", "PREFILL")}
    assert draft(api, a["id"], text_input("t", reuse=link("LZ", "pick")), d2).status_code == 200
    assert publish(api, a["id"]).status_code == 200
    return {"z": z, "a": a, "d2": d2}


def refusals(resp):
    assert resp.status_code == 409, resp.json()
    assert resp.json()["code"] == "RULE_VIOLATION"
    return [(f["inputKey"], f["reason"], f["detail"]) for f in resp.json()["fields"]]


def test_making_a_linked_button_multi_is_refused_on_draft_save(api, linked):
    got = draft(api, linked["z"]["id"], static("pick", "BUTTON", multi=True), static("dd"))
    assert refusals(got) == [("pick", "LINK_TARGET_MISMATCH", "LA.t")]


def test_making_a_prefilled_dropdown_multi_is_refused_on_draft_save(api, linked):
    got = draft(api, linked["z"]["id"], static("pick", "BUTTON"), static("dd", multi=True))
    assert refusals(got) == [("dd", "LINK_TARGET_MISMATCH", "LA.d2")]


def test_other_changes_to_a_linked_input_are_saved(api, linked):
    got = draft(api, linked["z"]["id"], static("pick", "BUTTON", options=("A", "B")), static("dd"))
    assert got.status_code == 200, got.json()


def test_a_link_only_in_a_successor_draft_does_not_block_but_publishing_it_does(api, linked):
    z, a = linked["z"], linked["a"]
    # A's Draft drops the links; its published version still has them
    assert draft(api, a["id"], text_input("t"), static("d2")).status_code == 200
    assert publish(api, a["id"]).status_code == 200
    # now only a Draft of A links pick: Z may make it multi …
    assert draft(api, a["id"], text_input("t", reuse=link("LZ", "pick"))).status_code == 200
    multi = draft(api, z["id"], static("pick", "BUTTON", multi=True), static("dd"))
    assert multi.status_code == 200, multi.json()
    assert publish(api, z["id"]).status_code == 200
    # … and A's Draft is the one refused when saved again
    got = draft(api, a["id"], text_input("t", reuse=link("LZ", "pick")))
    assert refusals(got) == [("t", "LINK_TYPE_MISMATCH", "LZ.pick")]


def test_publishing_is_refused_once_a_successor_publishes_a_link(api, linked):
    z, a = linked["z"], linked["a"]
    assert draft(api, a["id"], text_input("t"), static("d2")).status_code == 200
    assert publish(api, a["id"]).status_code == 200
    # Z saves the change while no published version links pick …
    assert (
        draft(api, z["id"], static("pick", "BUTTON", multi=True), static("dd")).status_code == 200
    )
    # … then A publishes a link to the single pick that Z is about to change
    assert draft(api, a["id"], text_input("t", reuse=link("LZ", "pick"))).status_code == 200
    assert publish(api, a["id"]).status_code == 200
    assert refusals(publish(api, z["id"])) == [("pick", "LINK_TARGET_MISMATCH", "LA.t")]


# --- the external read API (완료 기준 10) -----------------------------------------------------


def test_the_external_api_gives_a_multi_dropdown_like_a_multi_button(api, project):
    s = publish_system(api, "MDX", "PR", section("common", static("tags", multi=True)))
    r = register(api, s["id"], project["id"], project["rev"])
    assert save(api, r["id"], "tags", ["C", "A"]).status_code == 200
    key = {"Authorization": "Bearer ext-token"}
    inputs = api.get("/api/v1/ext/systems/MDX/inputs", headers=key).json()
    assert inputs["sections"][0]["inputs"][0]["multi"] is True
    got = api.get(
        "/api/v1/ext/systems/MDX/registrations/PRJ8", params={"revision": "EVT1"}, headers=key
    ).json()
    assert got["values"] == {"tags": ["A", "C"]}


# --- independent review follow-up -------------------------------------------------------------


def test_a_link_that_never_fit_the_published_source_does_not_block_other_changes(
    api, admin_conn, linked
):
    """A link made before the rule (here: Z's published pick turned multi behind A's Text link)
    is A's to fix; Z may still save Drafts that do not break a link themselves."""
    z = linked["z"]
    with admin_conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_SYS_INPUT_ATTR"
            " (SYS_VERSION_ID, INPUT_ID, ATTR_KEY, ATTR_SEQ, ATTR_VALUE)"
            " SELECT :v, INPUT_ID, 'multi_yn', 1, 'Y' FROM R_SYS_INPUT"
            " WHERE SYSTEM_ID = :s AND INPUT_KEY = 'pick'",
            v=z["latestVersionId"],
            s=z["id"],
        )
    admin_conn.commit()
    pick = static("pick", "BUTTON", multi=True)
    assert draft(api, z["id"], pick, static("dd", options=("A", "B"))).status_code == 200
    # a new break is still refused
    assert refusals(draft(api, z["id"], pick, static("dd", multi=True))) == [
        ("dd", "LINK_TARGET_MISMATCH", "LA.d2")
    ]


def test_each_successor_input_in_item_sections_is_named(api):
    z = publish_system(
        api,
        "IZ",
        "P",
        section("common"),
        section("ud", static("pick", "BUTTON"), subcat="USER_DEFINED"),
    )
    for code, keys in (("IA", ("t",)), ("IB", ("t1", "t2"))):
        s = new_system(api, code)
        preds(api, s["id"], z["id"])
        inputs = [text_input(k, reuse=link("IZ", "pick")) for k in keys]
        ud = section("ud", *inputs, subcat="USER_DEFINED")
        r = put_draft(api, s["id"], section("common"), ud)
        assert r.status_code == 200, r.json()
        assert publish(api, s["id"]).status_code == 200
    api.post(f"{SYS}/{z['id']}/draft", headers=ADMIN)
    got = put_draft(
        api,
        z["id"],
        section("common"),
        section("ud", static("pick", "BUTTON", multi=True), subcat="USER_DEFINED"),
    )
    assert refusals(got) == [
        ("pick", "LINK_TARGET_MISMATCH", "IA.t"),
        ("pick", "LINK_TARGET_MISMATCH", "IB.t1"),
        ("pick", "LINK_TARGET_MISMATCH", "IB.t2"),
    ]


def test_making_a_linked_multi_dropdown_single_is_refused(api):
    z = publish_system(api, "MSZ", "P", section("common", static("tags", multi=True)))
    a = new_system(api, "MSA")
    preds(api, a["id"], z["id"])
    by_link = {**static("by_link", multi=True), "reuse": link("MSZ", "tags")}
    by_prefill = {**static("by_prefill", multi=True), "reuse": link("MSZ", "tags", "PREFILL")}
    assert draft(api, a["id"], by_link, by_prefill).status_code == 200
    assert publish(api, a["id"]).status_code == 200
    assert refusals(draft(api, z["id"], static("tags"))) == [
        ("tags", "LINK_TARGET_MISMATCH", "MSA.by_link"),
        ("tags", "LINK_TARGET_MISMATCH", "MSA.by_prefill"),
    ]


def test_a_scope_change_also_reports_a_saved_change_that_now_breaks_a_link(api, linked):
    """The Scope check runs every Draft rule; a saved multi change that a successor's newer
    publish breaks shows up there too (spec.md → 선후행 관계)."""
    z, a = linked["z"], linked["a"]
    assert draft(api, a["id"], text_input("t"), static("d2")).status_code == 200
    assert publish(api, a["id"]).status_code == 200
    multi = static("pick", "BUTTON", multi=True)
    assert draft(api, z["id"], multi, static("dd")).status_code == 200
    assert draft(api, a["id"], text_input("t", reuse=link("LZ", "pick"))).status_code == 200
    assert publish(api, a["id"]).status_code == 200
    got = api.patch(f"{SYS}/{z['id']}", json={"scope": "PR"}, headers=ADMIN)
    assert ("pick", "LINK_TARGET_MISMATCH", "LA.t") in refusals(got)


def test_a_single_button_with_several_fixed_defaults_is_refused(api):
    s = new_system(api, "SBD")
    got = put_draft(api, s["id"], section("common", static("pick", "BUTTON", default=("A", "B"))))
    assert got.status_code == 400, got.json()
    assert [(f["inputKey"], f["reason"], f["detail"]) for f in got.json()["fields"]] == [
        ("pick", "MULTI_NOT_ALLOWED", "default_value")
    ]


def test_owner_views_and_the_pivot_sql_show_a_multi_dropdown_like_a_multi_button(
    api, admin_conn, project
):
    from tests.db.test_owner_views_db import _values
    from tests.db.test_pivot_sql_api import _as_owner, _pivot

    s = publish_system(api, "MDV", "PR", section("common", static("tags", multi=True)))
    r = register(api, s["id"], project["id"], project["rev"])
    assert save(api, r["id"], "tags", ["C", "A"]).status_code == 200
    rows = [(v["INPUT_KEY"], v["VALUE_SEQ"], v["VALUE_TEXT"]) for v in _values(admin_conn, "MDV")]
    assert rows == [("tags", 1, "A"), ("tags", 2, "C")]
    cols, got = _as_owner(_pivot(api, s["id"]).json()["sql"])
    assert (cols, got) == (
        ["PROJECT_CODE", "PROJECT_ID", "REVISION_NAME", "tags"],  # PROJECT_ID: P9zzm
        [("PRJ8", project["id"], "EVT1", "A, C")],
    )
