"""Sync requests: a recompute raises the request number (spec.md → Sync Query → 트리거, 변경 번호).

The System under test syncs one MERGE; the request number is read straight from SYNC_STATE.
"""

from datetime import date, timedelta

import pytest

from app import clock
from tests.db.helpers import PM, create_project, publish_system, register, section, text_input
from tests.db.test_link_sync_api import link, publish_linked
from tests.db.test_sync_query_api import MERGE, put_sync
from tests.db.test_version_apply_api import apply, new_version, static_default

REG = "/api/v1/registrations"


@pytest.fixture(autouse=True)
def _real_clock():
    yield
    clock.set_fixed(None)


def _sections(*extra) -> list[dict]:
    block = section("block", text_input("spec_path"), subcat="USER_DEFINED", name="Block")
    block["minItems"] = 0
    return [section("common", text_input("spec", required=True), text_input("memo"), *extra), block]


def make_system(api) -> dict:
    s = publish_system(api, "SYN", "P", *_sections())
    assert put_sync(api, s["id"], [(MERGE, None)]).status_code == 200
    return s


def make_project(api) -> dict:
    return create_project(api, "PRJS", "Sync")


@pytest.fixture
def system(api) -> dict:
    return make_system(api)


@pytest.fixture
def project(api) -> dict:
    return make_project(api)


def state(conn, reg_id: int) -> dict | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT REQ_SEQ, DONE_SEQ, REQ_EVENT, REQ_FP, TRY_CNT, FAILED_YN, NEXT_RUN_AT"
            " FROM R_SYNC_STATE WHERE REG_ID = :r",
            r=reg_id,
        )
        row = cur.fetchone()
    if row is None:
        return None
    keys = ("req", "done", "event", "fp", "tries", "failed", "next_run_at")
    return dict(zip(keys, row, strict=True))


def seq(conn, reg_id: int) -> int | None:
    s = state(conn, reg_id)
    return None if s is None else s["req"]


def cell(key: str, *values: str, item: str | None = None) -> dict:
    return {"inputKey": key, "item": item, "values": list(values)}


def save(api, reg_id: int, *changes, **extra) -> dict:
    r = api.patch(f"{REG}/{reg_id}/values", json={"changes": list(changes), **extra}, headers=PM)
    assert r.status_code == 200, r.json()
    return r.json()


def in_progress(api, system, project) -> int:
    reg = register(api, system["id"], project["id"], changes=[cell("spec", "A")])
    assert reg["status"] == "IN_PROGRESS"
    return reg["id"]


def test_becoming_in_progress_is_a_registered_request(api, admin_conn, system, project):
    reg_id = register(api, system["id"], project["id"])["id"]
    assert state(admin_conn, reg_id) is None  # INCOMPLETE: nothing to apply

    save(api, reg_id, cell("memo", "m"))
    assert state(admin_conn, reg_id) is None

    assert save(api, reg_id, cell("spec", "A"))["status"] == "IN_PROGRESS"
    s = state(admin_conn, reg_id)
    assert (s["req"], s["done"], s["event"], s["tries"], s["failed"]) == (
        1,
        0,
        "REGISTERED",
        0,
        "N",
    )
    assert len(s["fp"]) == 64 and s["next_run_at"] is not None


def test_created_in_progress_is_a_registered_request(api, admin_conn, system, project):
    reg_id = in_progress(api, system, project)
    assert (seq(admin_conn, reg_id), state(admin_conn, reg_id)["event"]) == (1, "REGISTERED")


def test_a_value_or_item_change_while_in_progress_raises_it(api, admin_conn, system, project):
    reg_id = in_progress(api, system, project)
    save(api, reg_id, cell("memo", "m"))
    assert seq(admin_conn, reg_id) == 2
    save(api, reg_id, cell("memo", "m"))  # the same value again
    assert seq(admin_conn, reg_id) == 2
    save(api, reg_id, itemsAdded=[{"sectionKey": "block", "name": "B1"}])
    assert seq(admin_conn, reg_id) == 3
    save(api, reg_id, cell("spec_path", "/p", item="B1"))
    assert seq(admin_conn, reg_id) == 4
    # unreflected, so the request still counts as a registration
    assert state(admin_conn, reg_id)["event"] == "REGISTERED"


def test_a_change_after_the_registration_was_applied_is_a_changed_request(
    api, admin_conn, system, project
):
    reg_id = in_progress(api, system, project)
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE R_SYNC_STATE SET DONE_SEQ = REQ_SEQ WHERE REG_ID = :r", r=reg_id)
    admin_conn.commit()
    save(api, reg_id, cell("memo", "m"))
    s = state(admin_conn, reg_id)
    assert (s["req"], s["done"], s["event"]) == (2, 1, "CHANGED")


def test_support_period_and_the_daily_recompute_do_not_raise_it(api, admin_conn, system, project):
    reg_id = in_progress(api, system, project)
    later = (date.today() + timedelta(days=400)).isoformat()
    r = api.patch(f"{REG}/{reg_id}", json={"supportEnd": later}, headers=PM)
    assert r.status_code == 200, r.json()
    job = api.post(
        "/internal/jobs/recompute-status", headers={"Authorization": "Bearer test-token"}
    )
    assert job.status_code == 200, job.json()
    assert seq(admin_conn, reg_id) == 1


def test_coming_back_from_done_is_a_registered_request(api, admin_conn, system, project):
    reg_id = in_progress(api, system, project)
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE R_SYNC_STATE SET DONE_SEQ = REQ_SEQ WHERE REG_ID = :r", r=reg_id)
    admin_conn.commit()
    past = (date.today() - timedelta(days=1)).isoformat()
    later = (date.today() + timedelta(days=400)).isoformat()
    assert api.patch(f"{REG}/{reg_id}", json={"supportEnd": past}, headers=PM).json()["status"] == (
        "DONE"
    )
    assert seq(admin_conn, reg_id) == 1
    api.patch(f"{REG}/{reg_id}", json={"supportEnd": later}, headers=PM)
    s = state(admin_conn, reg_id)
    assert (s["req"], s["event"]) == (2, "REGISTERED")


def test_a_link_sync_raises_it_on_the_successor(api, admin_conn, project):
    z = publish_system(api, "ZS", "P", section("common", text_input("out")))
    s = publish_linked(
        api, "SYL", "P", [z["id"]], section("common", text_input("spec", reuse=link("ZS", "out")))
    )
    assert put_sync(api, s["id"], [(MERGE, None)]).status_code == 200
    zreg = register(api, z["id"], project["id"], changes=[cell("out", "v1")])["id"]
    reg_id = register(api, s["id"], project["id"])["id"]
    assert seq(admin_conn, reg_id) == 1
    save(api, zreg, cell("out", "v2"))
    assert seq(admin_conn, reg_id) == 2


def test_a_bulk_apply_that_fills_a_default_raises_it(api, admin_conn, system, project):
    reg_id = in_progress(api, system, project)
    v2 = new_version(api, system["id"], *_sections(static_default("extra", "D")))
    assert apply(api, v2["versionId"], reg_id).status_code == 200
    assert seq(admin_conn, reg_id) == 2


def test_a_system_not_using_sync_gets_no_requests(api, admin_conn, project):
    s = publish_system(api, "OFF", "P", *_sections())
    assert put_sync(api, s["id"], [(MERGE, None)], use=False).status_code == 200
    reg_id = in_progress(api, s, project)
    save(api, reg_id, cell("memo", "m"))
    assert state(admin_conn, reg_id) is None


def test_turning_sync_on_only_records_the_current_fingerprint(api, admin_conn, project):
    s = publish_system(api, "LATE", "P", *_sections())
    reg_id = in_progress(api, s, project)
    assert put_sync(api, s["id"], [(MERGE, None)]).status_code == 200
    st = state(admin_conn, reg_id)
    assert (st["req"], st["done"]) == (0, 0) and len(st["fp"]) == 64

    assert put_sync(api, s["id"], [(MERGE, None)]).status_code == 200  # still on: no new baseline
    save(api, reg_id, cell("spec", "A"))  # the same value
    assert seq(admin_conn, reg_id) == 0
    save(api, reg_id, cell("spec", "B"))
    assert seq(admin_conn, reg_id) == 1


def test_a_new_change_restarts_a_failed_registration(api, admin_conn, system, project):
    reg_id = in_progress(api, system, project)
    with admin_conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYNC_STATE SET FAILED_YN = 'Y', TRY_CNT = 3, NEXT_RUN_AT = NULL,"
            " FAIL_MAIL_YN = 'N' WHERE REG_ID = :r",
            r=reg_id,
        )
    admin_conn.commit()
    save(api, reg_id, cell("memo", "m"))
    s = state(admin_conn, reg_id)
    assert (s["req"], s["tries"], s["failed"]) == (2, 0, "N")
    assert s["next_run_at"] is not None
