"""POST /internal/jobs/close-projects: closing Projects 30 days after their PRA Date.

spec.md → Project Status (자동 종료), ADR-0049.
"""

from datetime import date, timedelta

import pytest

from app import clock
from app.engine.project_rules import close_due
from app.repositories import projects
from tests.db.helpers import (
    PM,
    add_revision,
    create_project,
    publish_system,
    register,
    section,
    text_input,
)

JOB = "/internal/jobs/close-projects"
RECOMPUTE = "/internal/jobs/recompute-status"
TOKEN = {"Authorization": "Bearer test-token"}
PRA = "2027-09-01"


@pytest.fixture(autouse=True)
def _real_clock():
    yield
    clock.set_fixed(None)


@pytest.fixture
def systems(api):
    clock.set_fixed(date(2027, 1, 10))
    return (
        publish_system(api, "SP", "P", section("common", text_input("a"))),
        publish_system(api, "SPR", "PR", section("common", text_input("a"))),
    )


def _project(api, systems, code="PRJ1", pra=PRA) -> dict:
    """A Project with one per-Project and one per-Revision Registration, both IN_PROGRESS."""
    p = create_project(api, code, "One", praDate=pra)
    sp, spr = systems
    p["regs"] = [
        register(api, sp["id"], p["id"])["id"],
        register(api, spr["id"], p["id"], add_revision(api, p["id"], "EVT0")["id"])["id"],
    ]
    return p


def _run(api, day: str) -> int:
    """The day's batches in Airflow's order: recompute-status, then close-projects."""
    clock.set_fixed(date.fromisoformat(day))
    assert api.post(RECOMPUTE, headers=TOKEN).status_code == 200
    r = api.post(JOB, headers=TOKEN)
    assert r.status_code == 200, r.json()
    return r.json()["closed"]


def _project_row(admin_conn, project_id: int) -> tuple:
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT STATUS, UPDATED_BY, AUTO_CLOSE_YN FROM R_PROJECT WHERE PROJECT_ID = :p",
            p=project_id,
        )
        return cur.fetchone()


def _set_reg_status(admin_conn, reg_id: int, status: str) -> None:
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE R_REGISTRATION SET STATUS = :s WHERE REG_ID = :r", s=status, r=reg_id)
    admin_conn.commit()


def test_a_project_closes_30_days_after_its_pra_date(api, admin_conn, systems):
    p = _project(api, systems)
    assert _run(api, "2027-09-30") == 0  # every Registration DONE, but not 30 days yet
    assert _project_row(admin_conn, p["id"])[0] == "ONGOING"
    assert _run(api, "2027-10-01") == 1
    assert _project_row(admin_conn, p["id"]) == ("CLOSED", "SYSTEM", "Y")
    assert _run(api, "2027-10-01") == 0  # already closed: not counted again


def test_a_pra_date_on_the_31st_closes_30_days_later(api, admin_conn):
    clock.set_fixed(date(2027, 1, 10))
    p = create_project(api, "PRJ1", "One", praDate="2027-01-31")
    assert _run(api, "2027-03-01") == 0
    assert _run(api, "2027-03-02") == 1
    assert _project_row(admin_conn, p["id"])[0] == "CLOSED"


@pytest.mark.parametrize("change", ["reopened", "unfinished"])
def test_the_close_checks_the_conditions_again(api, admin_conn, systems, change):
    """A Project listed as a candidate but reopened, or given unfinished work, before the
    UPDATE stays open."""
    p = _project(api, systems)
    assert _run(api, "2027-09-30") == 0  # Registrations now DONE
    assert p["id"] in [pid for pid, _ in projects.close_candidates(admin_conn)]
    if change == "reopened":
        with admin_conn.cursor() as cur:
            cur.execute("UPDATE R_PROJECT SET AUTO_CLOSE_YN = 'N' WHERE PROJECT_ID = :p", p=p["id"])
        admin_conn.commit()
    else:
        _set_reg_status(admin_conn, p["regs"][0], "IN_PROGRESS")
    assert not projects.close_automatically(admin_conn, p["id"])
    admin_conn.commit()
    assert _project_row(admin_conn, p["id"])[0] == "ONGOING"


def test_the_company_preview_lists_what_the_job_would_close(api, admin_conn, db_root):
    """db/company/007 is how the first run is checked: same date rule as close_due."""
    sql = "\n".join(
        line
        for line in (db_root / "company" / "007_auto_close_preview.sql").read_text().splitlines()
        if not line.startswith("--")
    )
    sql = sql.strip().rstrip(";").replace("TRUNC(SYSDATE)", ":today")
    assert ":today" in sql
    clock.set_fixed(date(2027, 1, 10))
    pras = [date(2027, 1, 31), date(2027, 2, 28), date(2027, 4, 30), date(2028, 2, 29)]
    ids = {
        create_project(api, f"PRJ{i}", "One", praDate=pra.isoformat())["id"]: pra
        for i, pra in enumerate(pras)
    }
    days = sorted({pra + timedelta(days=d) for pra in pras for d in (28, 29, 30, 31)})
    for today in days:
        with admin_conn.cursor() as cur:
            cur.execute(sql, today=today)
            listed = {row[0] for row in cur.fetchall()}
        assert listed == {pid for pid, pra in ids.items() if close_due(pra, today)}, today


@pytest.mark.parametrize("status", ["IN_PROGRESS", "INCOMPLETE"])
@pytest.mark.parametrize("which", [0, 1], ids=["per-project", "per-revision"])
def test_one_unfinished_registration_keeps_the_project_open(
    api, admin_conn, systems, status, which
):
    p = _project(api, systems)
    clock.set_fixed(date(2027, 10, 1))
    assert api.post(RECOMPUTE, headers=TOKEN).status_code == 200
    _set_reg_status(admin_conn, p["regs"][which], status)  # e.g. a support end after the PRA
    assert api.post(JOB, headers=TOKEN).json() == {"closed": 0}
    assert _project_row(admin_conn, p["id"])[0] == "ONGOING"


def test_deactivated_registrations_do_not_keep_it_open(api, admin_conn, systems):
    p = _project(api, systems)
    api.post(f"/api/v1/registrations/{p['regs'][0]}/deactivate", headers=PM)
    assert _run(api, "2027-10-01") == 1
    assert _project_row(admin_conn, p["id"])[0] == "CLOSED"


def test_a_project_without_registrations_closes_by_the_date(api, admin_conn):
    clock.set_fixed(date(2027, 1, 10))
    p = create_project(api, "PRJ1", "One", praDate=PRA)
    assert _run(api, "2027-10-01") == 1
    assert _project_row(admin_conn, p["id"])[0] == "CLOSED"


def test_a_project_without_a_pra_date_stays_open(api, admin_conn):
    clock.set_fixed(date(2027, 1, 10))
    p = create_project(api, "PRJ1", "One", praDate=PRA)
    with admin_conn.cursor() as cur:  # made before P9n: no PRA Date
        cur.execute("UPDATE R_PROJECT SET PRA_DATE = NULL WHERE PROJECT_ID = :p", p=p["id"])
    admin_conn.commit()
    assert _run(api, "2030-01-01") == 0
    assert _project_row(admin_conn, p["id"])[0] == "ONGOING"


def test_a_project_a_person_reopened_is_not_closed_again(api, admin_conn, systems):
    p = _project(api, systems)
    other = _project(api, systems, code="PRJ2")
    assert _run(api, "2027-10-01") == 2
    r = api.patch(f"/api/v1/projects/{p['id']}", json={"status": "ONGOING"}, headers=PM)
    assert r.status_code == 200
    assert _project_row(admin_conn, p["id"]) == ("ONGOING", PM["X-User-Id"], "N")

    assert _run(api, "2027-10-02") == 0
    assert _project_row(admin_conn, p["id"])[0] == "ONGOING"
    assert _project_row(admin_conn, other["id"])[0] == "CLOSED"

    # a person may still close it; the mark stays, so a later reopen is final too
    api.patch(f"/api/v1/projects/{p['id']}", json={"status": "CLOSED"}, headers=PM)
    assert _project_row(admin_conn, p["id"])[0:3:2] == ("CLOSED", "N")


def test_a_project_a_person_closed_is_not_counted(api, admin_conn, systems):
    p = _project(api, systems)
    api.patch(f"/api/v1/projects/{p['id']}", json={"status": "CLOSED"}, headers=PM)
    assert _run(api, "2027-10-01") == 0
    assert _project_row(admin_conn, p["id"]) == ("CLOSED", PM["X-User-Id"], "Y")


def test_a_patch_that_keeps_ongoing_leaves_the_project_to_the_job(api, admin_conn):
    clock.set_fixed(date(2027, 1, 10))
    p = create_project(api, "PRJ1", "One", praDate=PRA)
    api.patch(f"/api/v1/projects/{p['id']}", json={"status": "ONGOING"}, headers=PM)
    assert _project_row(admin_conn, p["id"])[2] == "Y"  # only CLOSED → ONGOING is a reopen


def test_the_token_is_required(api):
    assert api.post(JOB).status_code == 401
    assert api.post(JOB, headers={"Authorization": "Bearer wrong"}).status_code == 401
