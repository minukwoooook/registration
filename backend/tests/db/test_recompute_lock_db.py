"""A recompute locks the Registration row before it reads (spec.md → Registration Status)."""

import threading
import time

import pytest

from app.auth.adapter import CurrentUser
from app.db import create_pool, unit_of_work
from app.models.registrations import ValuesPatch
from app.services import registrations
from tests.db.helpers import (
    create_project,
    make_settings,
    publish_system,
    register,
    section,
    text_input,
)

PM_USER = CurrentUser(
    user_id="pm01", name="pm01", team_code="SOC_DEV", team_name="SOC_DEV", is_admin=False
)


@pytest.fixture
def pool():
    p = create_pool(make_settings())
    yield p
    p.close(force=True)


def _patch(key: str, value: str) -> ValuesPatch:
    return ValuesPatch.model_validate(
        {"changes": [{"inputKey": key, "item": None, "values": [value]}]}
    )


def _status(conn, reg_id: int) -> str:
    with conn.cursor() as cur:
        cur.execute("SELECT STATUS FROM R_REGISTRATION WHERE REG_ID = :r", r=reg_id)
        return cur.fetchone()[0]


@pytest.fixture
def reg_id(api):
    s = publish_system(
        api, "LCK", "P", section("common", text_input("need", required=True), text_input("memo"))
    )
    p = create_project(api, "PRJL", "Lock")
    return register(api, s["id"], p["id"])["id"]


def _overlap(pool, reg_id: int, other) -> list[BaseException]:
    """Saves the last required value and, before it commits, runs `other(conn)` on a second
    connection; returns what `other` raised."""
    errors: list[BaseException] = []

    def run():
        try:
            with unit_of_work(pool) as conn:
                other(conn)
        except BaseException as e:  # noqa: BLE001 - returned to the test
            errors.append(e)

    with unit_of_work(pool) as conn:
        out = registrations.save_values(conn, reg_id, _patch("need", "x"), PM_USER)
        assert out.status == "IN_PROGRESS"
        b = threading.Thread(target=run)
        b.start()
        time.sleep(1)  # b now waits for this transaction
    b.join(10)
    return errors


def test_a_save_overlapping_the_last_required_value_judges_from_the_committed_values(
    admin_conn, pool, reg_id
):
    errors = _overlap(
        pool,
        reg_id,
        lambda conn: registrations.save_values(conn, reg_id, _patch("memo", "m"), PM_USER),
    )
    assert errors == []
    assert _status(admin_conn, reg_id) == "IN_PROGRESS"


def test_a_recompute_without_a_save_overlapping_it_does_not_write_a_stale_status(
    admin_conn, pool, reg_id
):
    errors = _overlap(
        pool, reg_id, lambda conn: registrations.recompute(conn, reg_id, "DATE", "SYSTEM")
    )
    assert errors == []
    assert _status(admin_conn, reg_id) == "IN_PROGRESS"
