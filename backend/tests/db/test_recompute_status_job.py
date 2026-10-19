"""POST /internal/jobs/recompute-status: the daily recompute of every Registration (reason DATE).

spec.md → Registration Status: a support period that has ended makes the Registration DONE.
"""

from datetime import date

import pytest

from app import clock
from tests.db.helpers import (
    PM,
    add_revision,
    create_project,
    events,
    publish_system,
    register,
    section,
    text_input,
)

JOB = "/internal/jobs/recompute-status"
TOKEN = {"Authorization": "Bearer test-token"}


@pytest.fixture(autouse=True)
def _real_clock():
    yield
    clock.set_fixed(None)


def _status(admin_conn, reg_id: int) -> str:
    with admin_conn.cursor() as cur:
        cur.execute("SELECT STATUS FROM R_REGISTRATION WHERE REG_ID = :r", r=reg_id)
        return cur.fetchone()[0]


def test_moving_today_past_the_support_end_makes_registrations_done(api, admin_conn):
    clock.set_fixed(date(2027, 1, 10))
    s = publish_system(api, "S", "PR", section("common", text_input("a")))
    early = create_project(api, "PRJ1", "One", praDate="2027-02-28")
    late = create_project(api, "PRJ2", "Two", praDate="2027-12-31")
    r0 = register(api, s["id"], early["id"], add_revision(api, early["id"], "EVT0")["id"])
    r1 = register(api, s["id"], late["id"], add_revision(api, late["id"], "EVT0")["id"])
    assert r0["status"] == r1["status"] == "IN_PROGRESS"

    clock.set_fixed(date(2027, 3, 1))
    r = api.post(JOB, headers=TOKEN)
    assert r.status_code == 200
    assert r.json() == {"changed": 1}
    assert _status(admin_conn, r0["id"]) == "DONE"
    assert _status(admin_conn, r1["id"]) == "IN_PROGRESS"
    assert events(admin_conn, r0["id"])[-1] == ("STATUS", "IN_PROGRESS", "DONE", "DATE")
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT CHANGED_BY FROM R_REG_EVENT_HIST WHERE REG_ID = :r AND REASON = 'DATE'",
            r=r0["id"],
        )
        assert cur.fetchall() == [("SYSTEM",)]

    assert api.post(JOB, headers=TOKEN).json() == {"changed": 0}  # nothing more to change


def test_recompute_keeps_deactivated_registrations(api, admin_conn):
    clock.set_fixed(date(2027, 1, 10))
    s = publish_system(api, "S", "P", section("common", text_input("a")))
    p = create_project(api, "PRJ1", "One", praDate="2027-02-28")
    reg = register(api, s["id"], p["id"])
    api.post(f"/api/v1/registrations/{reg['id']}/deactivate", headers=PM)
    clock.set_fixed(date(2027, 3, 1))
    assert api.post(JOB, headers=TOKEN).json() == {"changed": 0}
    assert _status(admin_conn, reg["id"]) == "DEACTIVATED"
