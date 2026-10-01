"""값 불러오기: GET /registrations/{id}/copy-sources, POST /registrations/{id}/copy-preview (P5).

spec.md → 값 불러오기. The preview is shaped like a values PATCH; applying it is a save with
source COPY.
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

REG = "/api/v1/registrations"


def change(key, values, item=None):
    return {"inputKey": key, "item": item, "values": values}


def _items(*names, section_key="blk"):
    return [{"sectionKey": section_key, "name": n} for n in names]


def _save(api, reg_id, *changes, **extra):
    r = api.patch(f"{REG}/{reg_id}/values", json={"changes": list(changes), **extra}, headers=PM)
    assert r.status_code == 200, r.json()
    return r.json()


def _preview(api, reg_id, source_id):
    return api.post(f"{REG}/{reg_id}/copy-preview", json={"sourceId": source_id}, headers=PM)


def _set_blocks(conn, rows):
    with conn.cursor() as cur:
        cur.execute("DELETE FROM DEV_BLOCK")
        cur.executemany(
            "INSERT INTO DEV_BLOCK (PROJECT_CODE, REVISION, BLOCK_NAME) VALUES (:1, :2, :3)", rows
        )
    conn.commit()


@pytest.fixture
def setup(api, admin_conn):
    """System with common Inputs, a Block Section and a User Defined Section; A칩 (source) has
    Blocks CPU·GPU·NPU, B칩 (target) has CPU·NPU in its list."""
    q = create_query(
        api,
        "SUBCAT_LIST",
        "SELECT BLOCK_NAME VALUE FROM DEV_BLOCK"
        " WHERE PROJECT_CODE = :project_code AND REVISION = :revision",
    )
    r = api.post(
        "/api/v1/admin/subcat-types",
        json={"typeCode": "BLK", "typeName": "Blk", "needRevision": True, "listQueryId": q},
        headers=ADMIN,
    )
    assert r.status_code == 201, r.json()
    _set_blocks(
        admin_conn,
        [("PA", "EVT1", "CPU"), ("PA", "EVT1", "GPU"), ("PA", "EVT1", "NPU")]
        + [("PB", "EVT1", "CPU"), ("PB", "EVT1", "NPU")],
    )
    s = publish_system(
        api,
        "CPY",
        "PR",
        section("common", text_input("jira_key"), text_input("memo")),
        section("blk", text_input("spec"), subcat="BLK"),
        section("ud", text_input("note"), subcat="USER_DEFINED"),
    )
    a = create_project(api, "PA", "A-Chip")
    b = create_project(api, "PB", "B-Chip")
    a_rev = add_revision(api, a["id"], "EVT1")
    b_rev = add_revision(api, b["id"], "EVT1")
    src = register(api, s["id"], a["id"], a_rev["id"])["id"]
    _save(
        api,
        src,
        change("jira_key", ["DV-A"]),
        change("spec", ["cpu.yaml"], "CPU"),
        change("spec", ["gpu.yaml"], "GPU"),
        change("spec", ["npu.yaml"], "NPU"),
        change("note", ["n1"], "Extra"),
        itemsAdded=_items("CPU", "GPU", "NPU") + _items("Extra", section_key="ud"),
    )
    dst = register(api, s["id"], b["id"], b_rev["id"])["id"]
    return {"system": s, "src": src, "dst": dst, "a": a, "b": b, "b_rev": b_rev}


def test_sources_are_the_other_registrations_of_the_system(api, setup):
    r = api.get(f"{REG}/{setup['dst']}/copy-sources", headers=PM)
    assert r.status_code == 200
    (only,) = r.json()
    assert {k: only[k] for k in ("registrationId", "projectDisplayName", "projectCode")} == {
        "registrationId": setup["src"],
        "projectDisplayName": "A-Chip",
        "projectCode": "PA",
    }
    assert (only["revisionName"], only["status"], only["versionNo"]) == ("EVT1", "IN_PROGRESS", 1)
    assert only["updatedAt"]


def test_preview_matches_blocks_against_the_target_list_and_adds_them(api, setup):
    r = _preview(api, setup["dst"], setup["src"])
    assert r.status_code == 200, r.json()
    p = r.json()
    assert p["changes"] == [
        {"inputKey": "jira_key", "item": None, "values": ["DV-A"], "current": []},
        {"inputKey": "spec", "item": "CPU", "values": ["cpu.yaml"], "current": []},
        {"inputKey": "spec", "item": "NPU", "values": ["npu.yaml"], "current": []},
        {"inputKey": "note", "item": "Extra", "values": ["n1"], "current": []},
    ]
    assert p["itemsAdded"] == _items("CPU", "NPU") + _items("Extra", section_key="ud")
    assert p["unmatchedItems"] == _items("GPU")
    assert p["skipped"] == []


def test_preview_keeps_target_only_values_and_shows_what_it_overwrites(api, setup):
    _save(
        api,
        setup["dst"],
        change("jira_key", ["DV-B"]),
        change("memo", ["mine"]),
        change("spec", ["cpu.yaml"], "CPU"),
        itemsAdded=_items("CPU"),
    )
    p = _preview(api, setup["dst"], setup["src"]).json()
    assert p["changes"] == [
        {"inputKey": "jira_key", "item": None, "values": ["DV-A"], "current": ["DV-B"]},
        {"inputKey": "spec", "item": "NPU", "values": ["npu.yaml"], "current": []},
        {"inputKey": "note", "item": "Extra", "values": ["n1"], "current": []},
    ]  # memo is not in the source; CPU spec is already the same
    assert p["itemsAdded"] == _items("NPU") + _items("Extra", section_key="ud")


def test_applying_the_preview_saves_copy_values(api, setup):
    p = _preview(api, setup["dst"], setup["src"]).json()
    body = {
        "changes": [{**c, "source": "COPY"} for c in p["changes"]],
        "itemsAdded": p["itemsAdded"],
    }
    r = api.patch(f"{REG}/{setup['dst']}/values", json=body, headers=PM)
    assert r.status_code == 200, r.json()
    form = api.get(f"{REG}/{setup['dst']}/form", headers=PM).json()
    assert {(v["inputKey"], v["item"], v["source"]) for v in form["values"]} == {
        ("jira_key", None, "COPY"),
        ("spec", "CPU", "COPY"),
        ("spec", "NPU", "COPY"),
        ("note", "Extra", "COPY"),
    }


def test_inputs_the_target_version_lacks_are_skipped(api, setup):
    s = setup["system"]
    api.post(f"/api/v1/admin/systems/{s['id']}/draft", headers=ADMIN)
    r = put_draft(
        api,
        s["id"],
        section("common", text_input("memo"), text_input("jira_new")),
        section("blk", text_input("spec"), subcat="BLK"),
        section("ud", text_input("note"), subcat="USER_DEFINED"),
    )
    assert r.status_code == 200, r.json()
    r = api.post(f"/api/v1/admin/systems/{s['id']}/draft/publish", json={}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    c = create_project(api, "PC", "C-Chip")
    newer = register(api, s["id"], c["id"], add_revision(api, c["id"], "EVT1")["id"])["id"]

    p = _preview(api, newer, setup["src"]).json()
    assert p["skipped"] == [{"inputKey": "jira_key", "item": None, "reason": "NOT_IN_VERSION"}]


def test_the_source_must_be_another_registration_of_the_same_system(api, setup):
    assert _preview(api, setup["dst"], setup["dst"]).status_code == 400
    other = publish_system(api, "OTHER", "P", section("common", text_input("x")))
    o = register(api, other["id"], setup["b"]["id"])["id"]
    assert _preview(api, setup["dst"], o).status_code == 400
    assert _preview(api, setup["dst"], 999999).status_code == 404
