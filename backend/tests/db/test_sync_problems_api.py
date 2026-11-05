"""Sync Query references missing from a definition (spec.md → Sync Query → 문제 상태; api.md →
GET /admin/systems/{id}/sync-query `problems`, Draft 경고 `SYNC_REF_MISSING`)."""

from tests.db.helpers import ADMIN, put_draft, section, text_input
from tests.db.test_sync_query_api import INSERT_ITEM, MERGE, get_sync, put_sync, sync_system

SYS = "/api/v1/admin/systems"


def test_a_draft_without_what_the_statements_refer_to_warns_and_publishing_makes_problems(api):
    s = sync_system(api)
    assert put_sync(api, s["id"], [(MERGE, None), (INSERT_ITEM, "block")]).status_code == 200
    assert get_sync(api, s["id"])["problems"] == []

    assert api.post(f"{SYS}/{s['id']}/draft", headers=ADMIN).status_code == 201
    r = put_draft(api, s["id"], section("common", text_input("other")))  # spec and block gone
    assert r.status_code == 200, r.json()
    expected = [
        {"sectionKey": None, "inputKey": "spec", "reason": "SYNC_REF_MISSING", "detail": "1"},
        {"sectionKey": None, "inputKey": "spec_path", "reason": "SYNC_REF_MISSING", "detail": "2"},
        {"sectionKey": "block", "inputKey": None, "reason": "SYNC_REF_MISSING", "detail": "2"},
    ]
    assert api.get(f"{SYS}/{s['id']}/draft", headers=ADMIN).json()["warnings"] == expected
    assert get_sync(api, s["id"])["problems"] == []  # the published version still has them

    r = api.post(f"{SYS}/{s['id']}/draft/publish", json={}, headers=ADMIN)
    assert r.status_code == 200, r.json()  # a warning never blocks
    assert r.json()["warnings"] == expected
    assert get_sync(api, s["id"])["problems"] == [
        {"seq": 1, "inputKey": "spec", "sectionKey": None},
        {"seq": 2, "inputKey": "spec_path", "sectionKey": None},
        {"seq": 2, "inputKey": None, "sectionKey": "block"},
    ]
