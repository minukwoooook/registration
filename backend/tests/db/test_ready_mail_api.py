"""The input-complete mail: sent once, when a Registration first becomes IN_PROGRESS.

spec.md → 등록 완료 알림.
"""

import pytest

from app import mail
from tests.db.helpers import (
    ADMIN,
    PM,
    add_product_types,
    add_revision,
    add_user,
    create_project,
    publish_system,
    register,
    section,
    text_input,
)

REG = "/api/v1/registrations"
SYS = "/api/v1/admin/systems"
BASE = "http://portal/common/v3/reg"


@pytest.fixture(autouse=True)
def _link_base(api):
    mail.configure(BASE)
    yield
    mail.configure("")


@pytest.fixture(autouse=True)
def _users(admin_conn):
    add_user(admin_conn, "own01", "DESIGN_SYS")
    add_user(admin_conn, "pm02", "SOC_DEV")
    add_product_types(admin_conn, "SOC")


def outbox(conn) -> list[tuple]:
    """(recipient, subject, body) of every mail, oldest first."""
    with conn.cursor() as cur:
        cur.execute("SELECT RECIPIENT, SUBJECT, BODY FROM DEV_MAIL_OUTBOX ORDER BY MAIL_ID")
        return [(r[0], r[1], r[2].read() if hasattr(r[2], "read") else r[2]) for r in cur]


def owned(api, system: dict, *user_ids: str) -> None:
    r = api.put(f"{SYS}/{system['id']}/owners", json={"userIds": list(user_ids)}, headers=ADMIN)
    assert r.status_code == 200, r.json()


def fill(api, reg_id: int, key: str, *values: str, headers=PM):
    changes = [{"inputKey": key, "item": None, "values": list(values)}]
    r = api.patch(f"{REG}/{reg_id}/values", json={"changes": changes}, headers=headers)
    assert r.status_code == 200, r.json()
    return r.json()


def needs_k():
    return section("common", text_input("k", required=True), text_input("note"))


def test_no_mail_while_the_registration_is_incomplete(api, admin_conn):
    s = publish_system(api, "SYS1", "PR", needs_k())
    p = create_project(api, "PRJ1", "One", plmName="One")
    r = register(api, s["id"], p["id"], add_revision(api, p["id"], "EVT0")["id"])
    assert r["status"] == "INCOMPLETE"
    assert outbox(admin_conn) == []


def test_becoming_in_progress_mails_the_adder_and_the_owners_once(api, admin_conn):
    s = publish_system(api, "SYS1", "PR", needs_k())
    owned(api, s, "own01")
    p = create_project(api, "PRJ1", "One", plmName="One")
    reg = register(api, s["id"], p["id"], add_revision(api, p["id"], "EVT0")["id"])

    assert fill(api, reg["id"], "k", "kv")["status"] == "IN_PROGRESS"

    mails = outbox(admin_conn)
    assert [m[0] for m in mails] == ["own01@example.com, pm01@example.com"]  # one mail for both
    recipient, subject, body = mails[0]
    assert subject == "[Registered] PRJ1 (One)/EVT0 · SYS1 name"
    assert body.index(f'href="{BASE}/registrations/{reg["id"]}"') < body.index("One")
    assert "kv" in body
    assert "(empty)" in body  # the optional `note`


def test_a_p_system_mail_has_no_revision(api, admin_conn):
    s = publish_system(api, "SYS1", "P", needs_k())
    p = create_project(api, "PRJ1", "One", plmName="One")
    reg = register(api, s["id"], p["id"])
    fill(api, reg["id"], "k", "kv")
    assert [m[1] for m in outbox(admin_conn)] == ["[Registered] PRJ1 (One) · SYS1 name"]


def test_the_project_name_is_the_code_and_nickname_whatever_the_alias(api, admin_conn):
    """Not the PLM name: Projects may share it (ADR-0048)."""
    s = publish_system(api, "SYS1", "P", needs_k())
    owned(api, s, "own01")
    p = create_project(api, "PRJ1", "One", plmName="Uno Platform")
    r = api.put(
        f"/api/v1/projects/{p['id']}/aliases",
        json={"aliases": [{"teamCode": "DESIGN_SYS", "alias": "Uno"}]},
        headers=ADMIN,
    )
    assert r.status_code == 200, r.json()
    reg = register(api, s["id"], p["id"])
    fill(api, reg["id"], "k", "kv")
    assert [(m[0], m[1]) for m in outbox(admin_conn)] == [
        ("own01@example.com, pm01@example.com", "[Registered] PRJ1 (One) · SYS1 name")
    ]


def test_an_empty_plm_name_does_not_change_the_project_name(api, admin_conn):
    s = publish_system(api, "SYS1", "P", needs_k())
    p = create_project(api, "PRJ1", "One", plmName="x")
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE R_PROJECT SET PLM_NAME = NULL")
    admin_conn.commit()
    reg = register(api, s["id"], p["id"])
    fill(api, reg["id"], "k", "kv")
    assert [m[1] for m in outbox(admin_conn)] == ["[Registered] PRJ1 (One) · SYS1 name"]


def test_an_address_outside_the_allowed_domains_is_not_mailed(api, admin_conn):
    s = publish_system(api, "SYS1", "P", needs_k())
    owned(api, s, "own01")
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE DEV_HR_USER SET EMAIL = 'own01@naver.com' WHERE USER_ID = 'own01'")
    admin_conn.commit()
    p = create_project(api, "PRJ1", "One", plmName="One")
    reg = register(api, s["id"], p["id"])
    fill(api, reg["id"], "k", "kv")
    assert [m[0] for m in outbox(admin_conn)] == ["pm01@example.com"]


def test_it_is_not_mailed_again_after_going_back_to_incomplete(api, admin_conn):
    s = publish_system(api, "SYS1", "P", needs_k())
    p = create_project(api, "PRJ1", "One", plmName="One")
    reg = register(api, s["id"], p["id"])
    fill(api, reg["id"], "k", "kv")
    assert fill(api, reg["id"], "k")["status"] == "INCOMPLETE"
    assert fill(api, reg["id"], "k", "again")["status"] == "IN_PROGRESS"
    assert len(outbox(admin_conn)) == 1


def test_coming_back_from_deactivated_is_not_mailed_again(api, admin_conn):
    s = publish_system(api, "SYS1", "P", needs_k())
    p = create_project(api, "PRJ1", "One", plmName="One")
    reg = register(api, s["id"], p["id"])
    fill(api, reg["id"], "k", "kv")
    assert api.post(f"{REG}/{reg['id']}/deactivate", headers=PM).status_code == 200
    assert api.post(f"{REG}/{reg['id']}/reactivate", headers=PM).status_code == 200
    assert len(outbox(admin_conn)) == 1


def test_a_registration_created_complete_is_mailed_on_creation(api, admin_conn):
    s = publish_system(api, "SYS1", "P", section("common", text_input("note")))
    p = create_project(api, "PRJ1", "One", plmName="One")
    register(api, s["id"], p["id"])
    assert [m[0] for m in outbox(admin_conn)] == ["pm01@example.com"]


def test_a_default_system_goes_to_the_project_creator_and_the_owners(api, admin_conn):
    s = publish_system(api, "DEF1", "PR", needs_k())
    owned(api, s, "own01")
    r = api.put(f"{SYS}/{s['id']}/default-ptypes", json={"productTypes": ["SOC"]}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    p = create_project(
        api, "PRJ1", "One", plmName="One", productType="SOC", headers={"X-User-Id": "pm02"}
    )
    add_revision(api, p["id"], "EVT0")  # pm01 adds the Revision, which registers DEF1
    with admin_conn.cursor() as cur:
        cur.execute("SELECT REG_ID, CREATED_BY, ORIGIN FROM R_REGISTRATION")
        reg_id, created_by, origin = cur.fetchone()
    assert (created_by, origin) == ("pm01", "DEFAULT_SYS")
    assert outbox(admin_conn) == []

    fill(api, reg_id, "k", "kv")

    assert [m[0] for m in outbox(admin_conn)] == ["own01@example.com, pm02@example.com"]


PT = "/api/v1/admin/product-types"


def easy(api, code: str, scope: str = "P") -> dict:
    """A System with no required Input, so a Registration is complete on creation."""
    return publish_system(api, code, scope, section("common", text_input("note")))


def as_default(api, *systems: dict) -> None:
    for s in systems:
        r = api.put(
            f"{SYS}/{s['id']}/default-ptypes", json={"productTypes": ["SOC"]}, headers=ADMIN
        )
        assert r.status_code == 200, r.json()


def subjects(conn, to: str) -> list[str]:
    return [m[1] for m in outbox(conn) if m[0] == to]


def test_defaults_complete_on_project_creation_go_out_as_one_bundle(api, admin_conn):
    a, b = easy(api, "DEF1"), easy(api, "DEF2")
    owned(api, b, "own01")
    as_default(api, a, b)

    p = create_project(api, "PRJ1", "One", plmName="One", productType="SOC")

    # The creator gets one bundle; the owner of DEF2 has only that one System: a single mail.
    assert subjects(admin_conn, "pm01@example.com") == ["[Registered] PRJ1 (One) · 2 Systems"]
    assert subjects(admin_conn, "own01@example.com") == ["[Registered] PRJ1 (One) · DEF2 name"]
    bundle_body = next(m[2] for m in outbox(admin_conn) if m[0] == "pm01@example.com")
    assert bundle_body.index(f'href="{BASE}/projects/{p["id"]}"') < bundle_body.index("One")
    assert bundle_body.index("DEF1 name") < bundle_body.index("DEF2 name")
    assert ">Input<" not in bundle_body  # names only


def test_users_with_the_same_bundle_share_one_mail(api, admin_conn):
    a, b = easy(api, "DEF1"), easy(api, "DEF2")
    owned(api, a, "own01")
    owned(api, b, "own01")
    as_default(api, a, b)

    create_project(api, "PRJ1", "One", plmName="One", productType="SOC")

    # The creator and the owner both get "System 2건": one mail with both addresses.
    assert [(m[0], m[1]) for m in outbox(admin_conn)] == [
        ("own01@example.com, pm01@example.com", "[Registered] PRJ1 (One) · 2 Systems")
    ]


def test_a_single_complete_default_is_a_normal_mail(api, admin_conn):
    as_default(api, easy(api, "DEF1"))
    create_project(api, "PRJ1", "One", plmName="One", productType="SOC")
    assert subjects(admin_conn, "pm01@example.com") == ["[Registered] PRJ1 (One) · DEF1 name"]


def test_a_default_left_incomplete_is_not_in_the_bundle_and_is_mailed_later(api, admin_conn):
    needs = publish_system(api, "DEF3", "P", needs_k())
    as_default(api, easy(api, "DEF1"), easy(api, "DEF2"), needs)
    create_project(api, "PRJ1", "One", plmName="One", productType="SOC")
    assert subjects(admin_conn, "pm01@example.com") == ["[Registered] PRJ1 (One) · 2 Systems"]

    with admin_conn.cursor() as cur:
        cur.execute("SELECT REG_ID FROM R_REGISTRATION WHERE STATUS = 'INCOMPLETE'")
        (reg_id,) = cur.fetchone()
    fill(api, reg_id, "k", "kv", headers={"X-User-Id": "pm02"})

    assert subjects(admin_conn, "pm01@example.com") == [
        "[Registered] PRJ1 (One) · 2 Systems",
        "[Registered] PRJ1 (One) · DEF3 name",
    ]


def test_defaults_complete_on_revision_creation_are_bundled_per_revision(api, admin_conn):
    p = create_project(api, "PRJ1", "One", plmName="One", productType="SOC")
    as_default(api, easy(api, "DEF1", "PR"), easy(api, "DEF2", "PR"))
    add_revision(api, p["id"], "EVT0")
    assert subjects(admin_conn, "pm01@example.com") == ["[Registered] PRJ1 (One)/EVT0 · 2 Systems"]


def test_apply_existing_bundles_per_project_and_revision(api, admin_conn):
    p1 = create_project(api, "PRJ1", "One", plmName="One", productType="SOC")
    create_project(api, "PRJ2", "Two", plmName="Two", productType="SOC")
    add_revision(api, p1["id"], "EVT0")
    as_default(api, easy(api, "DEF1"), easy(api, "DEF2"), easy(api, "DEF3", "PR"))
    assert outbox(admin_conn) == []

    r = api.post(f"{PT}/SOC/apply-existing", json={}, headers=ADMIN)
    assert r.status_code == 200, r.json()

    assert sorted(subjects(admin_conn, "pm01@example.com")) == [
        "[Registered] PRJ1 (One) · 2 Systems",
        "[Registered] PRJ1 (One)/EVT0 · DEF3 name",
        "[Registered] PRJ2 (Two) · 2 Systems",
    ]


def test_an_owner_missing_from_hr_is_skipped(api, admin_conn):
    s = publish_system(api, "SYS1", "P", needs_k())
    owned(api, s, "ghost")
    p = create_project(api, "PRJ1", "One", plmName="One")
    reg = register(api, s["id"], p["id"])
    fill(api, reg["id"], "k", "kv")
    assert [m[0] for m in outbox(admin_conn)] == ["pm01@example.com"]
