"""System owner views V_REG_SUMMARY, V_REG_VALUE and V_REG_PROJECT_REVISION (erd.md 8, ADR-0015)."""

import oracledb
import pytest

from tests.db.conftest import TEST_DB
from tests.db.helpers import (
    ADMIN,
    PM,
    add_revision,
    create_project,
    publish_system,
    put_draft,
    register,
    section,
    text_input,
)

REG = "/api/v1/registrations"


def _rows(conn, sql: str, **binds) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute(sql, binds)
        names = [d[0] for d in cur.description]
        return [dict(zip(names, r, strict=True)) for r in cur.fetchall()]


def _summary(conn, system_code: str) -> list[dict]:
    return _rows(
        conn,
        "SELECT * FROM R_V_REG_SUMMARY WHERE SYSTEM_CODE = :s ORDER BY PROJECT_CODE, REVISION_NAME",
        s=system_code,
    )


def _values(conn, system_code: str) -> list[dict]:
    return _rows(
        conn,
        "SELECT * FROM R_V_REG_VALUE WHERE SYSTEM_CODE = :s"
        " ORDER BY PROJECT_CODE, INPUT_KEY, ITEM_NAME, VALUE_SEQ",
        s=system_code,
    )


def _save(api, reg_id, changes, **extra):
    r = api.patch(f"{REG}/{reg_id}/values", json={"changes": changes, **extra}, headers=PM)
    assert r.status_code == 200, r.json()


def _new_version(api, system_id, *sections) -> int:
    r = api.post(f"/api/v1/admin/systems/{system_id}/draft", headers=ADMIN)
    assert r.status_code == 201, r.json()
    assert put_draft(api, system_id, *sections).status_code == 200
    r = api.post(f"/api/v1/admin/systems/{system_id}/draft/publish", json={}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    return r.json()["versionId"]


def _point(conn, reg_id: int, version_id: int) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_REGISTRATION SET SYS_VERSION_ID = :v WHERE REG_ID = :r",
            v=version_id,
            r=reg_id,
        )
    conn.commit()


@pytest.fixture
def project(api):
    p = create_project(api, "PRJ1", "One", praDate="2027-06-30")
    evt0 = add_revision(api, p["id"], "EVT0")
    evt1 = add_revision(api, p["id"], "EVT1")
    return {"id": p["id"], "evt0": evt0["id"], "evt1": evt1["id"]}


def test_summary_effective_end_follows_pra_date_or_support_end(api, admin_conn, project):
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("a")))
    p_sys = publish_system(api, "PSYS", "P", section("common", text_input("a")))
    r0 = register(api, pr["id"], project["id"], project["evt0"])
    r1 = register(api, pr["id"], project["id"], project["evt1"])
    register(api, p_sys["id"], project["id"])
    api.patch(f"{REG}/{r1['id']}", json={"supportEnd": "2028-03-31"}, headers=PM)

    pr_rows = _summary(admin_conn, "PRSYS")
    assert [(r["REVISION_NAME"], str(r["SUPPORT_END_EFF"])[:10]) for r in pr_rows] == [
        ("EVT0", "2027-06-30"),
        ("EVT1", "2028-03-31"),
    ]
    assert pr_rows[0]["PROJECT_NAME"] == "One"
    assert pr_rows[0]["VERSION_NO"] == 1
    assert pr_rows[0]["STATUS"] == "IN_PROGRESS"
    assert pr_rows[0]["ORIGIN"] == "MANUAL"
    assert pr_rows[0]["CREATED_BY"] == "pm01"
    assert str(pr_rows[0]["PRA_DATE"])[:10] == "2027-06-30"
    assert "MTO_DATE" not in pr_rows[0]
    assert pr_rows[0]["HEALTH_STATUS"] is None

    (p_row,) = _summary(admin_conn, "PSYS")
    assert p_row["REVISION_NAME"] is None
    assert str(p_row["SUPPORT_END_EFF"])[:10] == "2027-06-30"  # the PRA Date
    assert r0["status"] == "IN_PROGRESS"


def test_summary_has_no_end_when_the_pra_date_is_empty(api, admin_conn, project):
    p_sys = publish_system(api, "PSYS", "P", section("common", text_input("a")))
    register(api, p_sys["id"], project["id"])
    with admin_conn.cursor() as cur:  # a Project made before P9n
        cur.execute("UPDATE R_PROJECT SET PRA_DATE = NULL WHERE PROJECT_ID = :p", p=project["id"])
    admin_conn.commit()
    (row,) = _summary(admin_conn, "PSYS")
    assert (row["PRA_DATE"], row["SUPPORT_END_EFF"]) == (None, None)


def test_summary_shows_the_latest_health_result(api, admin_conn, project):
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("a")))
    r = register(api, pr["id"], project["id"], project["evt0"])
    with admin_conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_HEALTH_LATEST (REG_ID, STATUS, MESSAGE, CHECKED_AT)"
            " VALUES (:r, 'WARN', 'm', SYSTIMESTAMP)",
            r=r["id"],
        )
    admin_conn.commit()
    assert _summary(admin_conn, "PRSYS")[0]["HEALTH_STATUS"] == "WARN"


def test_summary_updated_at_moves_with_a_value_change(api, admin_conn, project):
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("a")))
    r = register(api, pr["id"], project["id"], project["evt0"])
    before = _summary(admin_conn, "PRSYS")[0]["UPDATED_AT"]
    _save(api, r["id"], [{"inputKey": "a", "item": None, "values": ["x"]}])
    after = _summary(admin_conn, "PRSYS")[0]["UPDATED_AT"]
    assert after > before


def test_value_rows_of_common_and_item_sections(api, admin_conn, project):
    pr = publish_system(
        api,
        "PRSYS",
        "PR",
        section("common", text_input("a", label="A 라벨")),
        section("ud", text_input("b"), subcat="USER_DEFINED", name="Parts"),
    )
    r = register(api, pr["id"], project["id"], project["evt0"])
    _save(
        api,
        r["id"],
        [
            {"inputKey": "a", "item": None, "values": ["x"]},
            {"inputKey": "b", "item": "P1", "values": ["y1"]},
            {"inputKey": "b", "item": "P2", "values": ["y2"]},
        ],
        itemsAdded=[{"sectionKey": "ud", "name": "P1"}, {"sectionKey": "ud", "name": "P2"}],
    )
    _save(api, r["id"], [], itemsRemoved=[{"sectionKey": "ud", "name": "P2"}])

    rows = _values(admin_conn, "PRSYS")
    picked = [
        (
            v["SECTION_KEY"],
            v["SECTION_NAME"],
            v["SUBCAT_TYPE"],
            v["ITEM_NAME"],
            v["INPUT_KEY"],
            v["LABEL"],
            v["VALUE_SEQ"],
            v["VALUE_TEXT"],
            v["VALUE_SOURCE"],
            v["IN_VERSION_YN"],
        )
        for v in rows
    ]
    assert picked == [
        ("common", "Common", None, None, "a", "A 라벨", 1, "x", "USER", "Y"),
        ("ud", "Parts", "USER_DEFINED", "P1", "b", "b", 1, "y1", "USER", "Y"),
    ]  # the removed Item P2 is left out
    assert rows[0]["REVISION_NAME"] == "EVT0"
    assert rows[0]["VERSION_NO"] == 1
    assert rows[0]["UPDATED_AT"] is not None


def test_value_of_an_input_dropped_from_the_version_is_kept_with_its_last_label(
    api, admin_conn, project
):
    pr = publish_system(
        api, "PRSYS", "PR", section("common", text_input("a"), text_input("old", label="옛 v1"))
    )
    r = register(api, pr["id"], project["id"], project["evt0"])
    _save(api, r["id"], [{"inputKey": "old", "item": None, "values": ["keep"]}])
    _new_version(
        api, pr["id"], section("common", text_input("a"), text_input("old", label="옛 v2"))
    )
    v3 = _new_version(api, pr["id"], section("common", text_input("a")))
    _point(admin_conn, r["id"], v3)

    (row,) = _values(admin_conn, "PRSYS")
    assert (row["INPUT_KEY"], row["VALUE_TEXT"], row["IN_VERSION_YN"], row["LABEL"]) == (
        "old",
        "keep",
        "N",
        "옛 v2",
    )
    assert row["VERSION_NO"] == 3


def test_value_rows_carry_the_registration_status_and_missing_count(api, admin_conn, project):
    pr = publish_system(
        api,
        "PRSYS",
        "PR",
        section("common", text_input("a", required=True), text_input("b", required=True)),
    )
    r = register(api, pr["id"], project["id"], project["evt0"])
    _save(api, r["id"], [{"inputKey": "a", "item": None, "values": ["x"]}])

    def status_pairs():
        values = {(v["STATUS"], v["MISSING_CNT"]) for v in _values(admin_conn, "PRSYS")}
        (s,) = _summary(admin_conn, "PRSYS")
        return values, (s["STATUS"], s["MISSING_CNT"])

    assert status_pairs() == ({("INCOMPLETE", 1)}, ("INCOMPLETE", 1))
    _save(api, r["id"], [{"inputKey": "b", "item": None, "values": ["y"]}])
    assert status_pairs() == ({("IN_PROGRESS", 0)}, ("IN_PROGRESS", 0))


def test_value_view_keeps_its_columns_and_adds_status_at_the_end(admin_conn):
    with admin_conn.cursor() as cur:
        cur.execute("SELECT * FROM R_V_REG_VALUE WHERE 1 = 0")
        names = [d[0] for d in cur.description]
    assert names == [
        "SYSTEM_CODE",
        "SYSTEM_GROUP",
        "PROJECT_CODE",
        "REVISION_NAME",
        "VERSION_NO",
        "SECTION_KEY",
        "SECTION_NAME",
        "SUBCAT_TYPE",
        "ITEM_NAME",
        "INPUT_KEY",
        "LABEL",
        "VALUE_SEQ",
        "VALUE_TEXT",
        "VALUE_SOURCE",
        "IN_VERSION_YN",
        "UPDATED_AT",
        "STATUS",
        "MISSING_CNT",
        "PROJECT_ID",  # P9zzm: a Project Code may repeat (ADR-0044)
        "PROJECT_NAME",
        "PLM_CODE",
        "PROJECT_REVISION_ID",  # P9zzp: a key that survives a rename (ADR-0046)
        "PROJECT_STATUS",  # P9zzr
        "INPUT_GROUP_NAME",  # P9zzs: the zone the value shows in (ADR-0047)
    ]


def test_summary_view_adds_the_project_id_and_plm_code_at_the_end(admin_conn):
    with admin_conn.cursor() as cur:
        cur.execute("SELECT * FROM R_V_REG_SUMMARY WHERE 1 = 0")
        names = [d[0] for d in cur.description]
    assert names[-6:] == [
        "CREATED_BY", "UPDATED_AT", "PROJECT_ID", "PLM_CODE", "PROJECT_REVISION_ID",
        "PROJECT_STATUS",  # P9zzr
    ]


def test_views_tell_projects_sharing_a_code_apart(api, admin_conn):
    s = publish_system(api, "PSYS", "P", section("common", text_input("note")))
    pids = []
    for name, note in (("Alpha", "a"), ("Beta", "b")):
        p = create_project(api, "TWIN", name, plmCode=f"PLM-{name}")
        reg = register(api, s["id"], p["id"])
        _save(api, reg["id"], [{"inputKey": "note", "item": None, "values": [note]}])
        pids.append(p["id"])
    summary = sorted(
        (r["PROJECT_ID"], r["PROJECT_NAME"], r["PLM_CODE"]) for r in _summary(admin_conn, "PSYS")
    )
    assert summary == [(pids[0], "Alpha", "PLM-Alpha"), (pids[1], "Beta", "PLM-Beta")]
    values = sorted(
        (r["PROJECT_ID"], r["PROJECT_NAME"], r["PLM_CODE"], r["VALUE_TEXT"])
        for r in _values(admin_conn, "PSYS")
    )
    assert values == [(pids[0], "Alpha", "PLM-Alpha", "a"), (pids[1], "Beta", "PLM-Beta", "b")]


_BLANK_COLS = (
    "SECTION_KEY",
    "SECTION_NAME",
    "SUBCAT_TYPE",
    "ITEM_NAME",
    "INPUT_KEY",
    "LABEL",
    "VALUE_SEQ",
    "VALUE_TEXT",
    "VALUE_SOURCE",
)


def _created_at(conn, reg_id: int):
    with conn.cursor() as cur:
        cur.execute("SELECT CREATED_AT FROM R_REGISTRATION WHERE REG_ID = :r", r=reg_id)
        return cur.fetchone()[0]


def _assert_blank_row(row: dict, conn, reg_id: int, status: str, missing: int) -> None:
    assert [row[c] for c in _BLANK_COLS] == [None] * len(_BLANK_COLS)
    assert (row["STATUS"], row["MISSING_CNT"], row["IN_VERSION_YN"]) == (status, missing, "Y")
    assert (row["PROJECT_CODE"], row["VERSION_NO"]) == ("PRJ1", 1)
    assert row["UPDATED_AT"] == _created_at(conn, reg_id)


def test_a_registration_without_values_shows_one_blank_row(api, admin_conn, project):
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("a", required=True)))
    r = register(api, pr["id"], project["id"], project["evt0"])

    (row,) = _values(admin_conn, "PRSYS")
    _assert_blank_row(row, admin_conn, r["id"], "INCOMPLETE", 1)
    assert (row["SYSTEM_CODE"], row["REVISION_NAME"]) == ("PRSYS", "EVT0")

    _save(api, r["id"], [{"inputKey": "a", "item": None, "values": ["x"]}])
    (row,) = _values(admin_conn, "PRSYS")  # the value row replaces the blank row
    assert (row["INPUT_KEY"], row["VALUE_TEXT"], row["STATUS"]) == ("a", "x", "IN_PROGRESS")

    _save(api, r["id"], [{"inputKey": "a", "item": None, "values": []}])
    (row,) = _values(admin_conn, "PRSYS")  # all values cleared: the blank row is back
    _assert_blank_row(row, admin_conn, r["id"], "INCOMPLETE", 1)


def test_a_system_without_inputs_shows_one_blank_row_per_registration(api, admin_conn, project):
    pr = publish_system(api, "SUPPORT", "PR", section("common"))
    r0 = register(api, pr["id"], project["id"], project["evt0"])
    r1 = register(api, pr["id"], project["id"], project["evt1"])

    rows = _values(admin_conn, "SUPPORT")
    assert [r["REVISION_NAME"] for r in sorted(rows, key=lambda r: r["REVISION_NAME"])] == [
        "EVT0",
        "EVT1",
    ]
    by_rev = {r["REVISION_NAME"]: r for r in rows}
    _assert_blank_row(by_rev["EVT0"], admin_conn, r0["id"], "IN_PROGRESS", 0)
    _assert_blank_row(by_rev["EVT1"], admin_conn, r1["id"], "IN_PROGRESS", 0)


def test_values_only_on_removed_items_leave_a_blank_row(api, admin_conn, project):
    pr = publish_system(
        api,
        "PRSYS",
        "PR",
        section("common"),
        section("ud", text_input("b"), subcat="USER_DEFINED", name="Parts"),
    )
    r = register(api, pr["id"], project["id"], project["evt0"])
    _save(
        api,
        r["id"],
        [{"inputKey": "b", "item": "P1", "values": ["y1"]}],
        itemsAdded=[{"sectionKey": "ud", "name": "P1"}],
    )
    _save(api, r["id"], [], itemsRemoved=[{"sectionKey": "ud", "name": "P1"}])

    (row,) = _values(admin_conn, "PRSYS")
    assert [row[c] for c in _BLANK_COLS] == [None] * len(_BLANK_COLS)
    assert row["STATUS"] == _summary(admin_conn, "PRSYS")[0]["STATUS"]


def test_a_registration_with_values_has_no_blank_row(api, admin_conn, project):
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("a"), text_input("b")))
    r = register(api, pr["id"], project["id"], project["evt0"])
    _save(api, r["id"], [{"inputKey": "a", "item": None, "values": ["x"]}])  # b stays empty
    assert [v["INPUT_KEY"] for v in _values(admin_conn, "PRSYS")] == ["a"]


def test_a_deactivated_registration_without_values_keeps_its_status(api, admin_conn, project):
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("a")))
    r = register(api, pr["id"], project["id"], project["evt0"])
    assert api.post(f"{REG}/{r['id']}/deactivate", headers=PM).status_code == 200

    (row,) = _values(admin_conn, "PRSYS")
    assert (row["INPUT_KEY"], row["STATUS"]) == (None, "DEACTIVATED")


def test_values_only_on_inputs_dropped_from_the_version_leave_no_blank_row(
    api, admin_conn, project
):
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("old")))
    r = register(api, pr["id"], project["id"], project["evt0"])
    _save(api, r["id"], [{"inputKey": "old", "item": None, "values": ["keep"]}])
    v2 = _new_version(api, pr["id"], section("common", text_input("a")))
    _point(admin_conn, r["id"], v2)

    rows = _values(admin_conn, "PRSYS")
    assert [(v["INPUT_KEY"], v["IN_VERSION_YN"]) for v in rows] == [("old", "N")]


def test_every_summary_registration_has_value_rows_and_blank_rows_match_it(
    api, admin_conn, project
):
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("a"), text_input("b")))
    p_sys = publish_system(api, "PSYS", "P", section("common"))
    filled = register(api, pr["id"], project["id"], project["evt0"])
    register(api, pr["id"], project["id"], project["evt1"])  # no values
    register(api, p_sys["id"], project["id"])  # no Inputs
    _save(
        api,
        filled["id"],
        [
            {"inputKey": "a", "item": None, "values": ["x"]},
            {"inputKey": "b", "item": None, "values": ["y"]},
        ],
    )

    def key(row):
        return (row["SYSTEM_CODE"], row["PROJECT_CODE"], row["REVISION_NAME"])

    summary = {
        key(s): (s["STATUS"], s["MISSING_CNT"])
        for code in ("PRSYS", "PSYS")
        for s in _summary(admin_conn, code)
    }
    values = [v for code in ("PRSYS", "PSYS") for v in _values(admin_conn, code)]
    assert {key(v) for v in values} == set(summary)  # every Registration shows, nothing extra
    blanks = [v for v in values if v["INPUT_KEY"] is None]
    assert sorted((key(v) for v in blanks), key=str) == sorted(
        [("PRSYS", "PRJ1", "EVT1"), ("PSYS", "PRJ1", None)], key=str
    )
    assert all((v["STATUS"], v["MISSING_CNT"]) == summary[key(v)] for v in values)


def _set_group(conn, system_id: int, group: str | None) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_SYSTEM SET SYSTEM_GROUP = :g WHERE SYSTEM_ID = :s", g=group, s=system_id
        )
    conn.commit()


def _as_owner(sql: str) -> list[tuple]:
    with oracledb.connect(dsn=TEST_DB["dsn"], user="REG_OWNER", password="reg_owner") as conn:
        with conn.cursor() as cur:
            cur.execute(f"ALTER SESSION SET CURRENT_SCHEMA = {TEST_DB['user']}")
            cur.execute(sql)
            return cur.fetchall()


def test_owner_sees_the_system_group(api, admin_conn, project):
    grouped = publish_system(api, "PRSYS", "PR", section("common", text_input("a")))
    loose = publish_system(api, "PSYS", "P", section("common", text_input("a")))
    _set_group(admin_conn, grouped["id"], "Infra")
    _set_group(admin_conn, loose["id"], None)  # made before groups existed
    r = register(api, grouped["id"], project["id"], project["evt0"])
    register(api, loose["id"], project["id"])
    _save(api, r["id"], [{"inputKey": "a", "item": None, "values": ["x"]}])

    assert _as_owner(
        "SELECT SYSTEM_CODE, SYSTEM_GROUP FROM R_V_REG_SUMMARY ORDER BY SYSTEM_CODE"
    ) == [("PRSYS", "Infra"), ("PSYS", None)]
    assert _as_owner(
        "SELECT SYSTEM_CODE, SYSTEM_GROUP, VALUE_TEXT, STATUS, MISSING_CNT FROM R_V_REG_VALUE"
        " ORDER BY SYSTEM_CODE"
    ) == [("PRSYS", "Infra", "x", "IN_PROGRESS", 0), ("PSYS", None, None, "IN_PROGRESS", 0)]


@pytest.mark.parametrize("group", [" Infra", "Infra ", " "])
def test_a_group_with_surrounding_spaces_is_refused_by_the_db(api, admin_conn, group):
    s = publish_system(api, "PRSYS", "PR", section("common"))
    with pytest.raises(oracledb.IntegrityError, match="R_CK_SYS_SYSTEM_GROUP"):
        _set_group(admin_conn, s["id"], group)
    admin_conn.rollback()


# --- PROJECT_REVISION_ID (P9zzp, ADR-0046) ---------------------------------------------------


def test_views_carry_the_project_revision_id_and_keep_it_over_a_rename(api, admin_conn, project):
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("a")))
    p_sys = publish_system(api, "PSYS", "P", section("common", text_input("a")))
    p_val = publish_system(api, "PVAL", "P", section("common", text_input("a")))
    r0 = register(api, pr["id"], project["id"], project["evt0"])
    register(api, pr["id"], project["id"], project["evt1"])  # no value: the blank row
    register(api, p_sys["id"], project["id"])  # no value: the blank row
    rp = register(api, p_val["id"], project["id"])  # a value row
    _save(api, r0["id"], [{"inputKey": "a", "item": None, "values": ["x"]}])
    _save(api, rp["id"], [{"inputKey": "a", "item": None, "values": ["y"]}])

    def keys():
        summary = {
            (s["SYSTEM_CODE"], s["REVISION_NAME"], s["PROJECT_REVISION_ID"])
            for code in ("PRSYS", "PSYS", "PVAL")
            for s in _summary(admin_conn, code)
        }
        values = {
            (v["SYSTEM_CODE"], v["REVISION_NAME"], v["PROJECT_REVISION_ID"])
            for code in ("PRSYS", "PSYS", "PVAL")
            for v in _values(admin_conn, code)
        }
        return summary, values

    expected = {
        ("PRSYS", "EVT0", project["evt0"]),
        ("PRSYS", "EVT1", project["evt1"]),
        ("PSYS", None, None),  # a P System has no Revision
        ("PVAL", None, None),
    }
    assert keys() == (expected, expected)

    r = api.patch(f"/api/v1/revisions/{project['evt0']}", json={"name": "PROTO"}, headers=PM)
    assert r.status_code == 200, r.json()
    renamed = (expected - {("PRSYS", "EVT0", project["evt0"])}) | {
        ("PRSYS", "PROTO", project["evt0"])
    }
    assert keys() == (renamed, renamed)


def _project_revisions(conn) -> list[tuple]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT * FROM R_V_REG_PROJECT_REVISION"
            " ORDER BY PROJECT_CODE, PROJECT_REVISION_ID NULLS FIRST"
        )
        return [tuple(d[0] for d in cur.description), *cur.fetchall()]


def test_project_revision_view_has_a_row_per_revision_and_one_for_a_project_without(
    api, admin_conn, project
):
    """No Registration is needed; a Project with Revisions has no NULL row."""
    bare = create_project(api, "PRJ2", "Two", plmCode=None, plmName=None)
    names, *rows = _project_revisions(admin_conn)
    assert names == (
        "PROJECT_ID", "PROJECT_CODE", "PROJECT_NAME", "PLM_CODE", "PROJECT_REVISION_ID",
        "REVISION_NAME", "PROJECT_STATUS",
    )
    assert rows == [
        (project["id"], "PRJ1", "One", "LPLM-PRJ1", project["evt0"], "EVT0", "ONGOING"),
        (project["id"], "PRJ1", "One", "LPLM-PRJ1", project["evt1"], "EVT1", "ONGOING"),
        (bare["id"], "PRJ2", "Two", None, None, None, "ONGOING"),
    ]


def test_project_revision_view_follows_renames_and_deletes(api, admin_conn, project):
    r = api.patch(
        f"/api/v1/projects/{project['id']}/code", json={"code": "PRJ1X", "name": "Uno"},
        headers=PM,
    )
    assert r.status_code == 200, r.json()
    assert api.delete(f"/api/v1/revisions/{project['evt1']}", headers=PM).status_code == 204
    _, *rows = _project_revisions(admin_conn)
    assert [(r[0], r[1], r[2], r[4], r[5]) for r in rows] == [
        (project["id"], "PRJ1X", "Uno", project["evt0"], "EVT0")
    ]


def test_owner_reads_the_project_revision_view(api, project):
    assert _as_owner(
        "SELECT PROJECT_REVISION_ID, REVISION_NAME FROM R_V_REG_PROJECT_REVISION"
        " ORDER BY PROJECT_REVISION_ID"
    ) == [(project["evt0"], "EVT0"), (project["evt1"], "EVT1")]


# --- PROJECT_STATUS (P9zzr) -------------------------------------------------------------------


def test_every_view_shows_the_project_status_and_follows_a_close(api, admin_conn, project):
    """Value rows, blank rows and a Project without Revisions all carry it; nothing is dropped."""
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("a")))
    r0 = register(api, pr["id"], project["id"], project["evt0"])
    register(api, pr["id"], project["id"], project["evt1"])  # no value: the blank row
    _save(api, r0["id"], [{"inputKey": "a", "item": None, "values": ["x"]}])
    bare = create_project(api, "PRJ2", "Two", plmCode=None, plmName=None)

    def statuses():
        summary = {(s["REVISION_NAME"], s["STATUS"], s["PROJECT_STATUS"])
                   for s in _summary(admin_conn, "PRSYS")}
        values = {(v["REVISION_NAME"], v["VALUE_TEXT"], v["PROJECT_STATUS"])
                  for v in _values(admin_conn, "PRSYS")}
        revisions = {(r[1], r[5], r[6]) for r in _project_revisions(admin_conn)[1:]}
        return summary, values, revisions

    assert statuses() == (
        {("EVT0", "IN_PROGRESS", "ONGOING"), ("EVT1", "IN_PROGRESS", "ONGOING")},
        {("EVT0", "x", "ONGOING"), ("EVT1", None, "ONGOING")},
        {("PRJ1", "EVT0", "ONGOING"), ("PRJ1", "EVT1", "ONGOING"), ("PRJ2", None, "ONGOING")},
    )
    r = api.patch(f"/api/v1/projects/{project['id']}", json={"status": "CLOSED"}, headers=PM)
    assert r.status_code == 200, r.json()
    assert statuses() == (  # only PRJ1 closed: PRJ2 still ONGOING
        {("EVT0", "IN_PROGRESS", "CLOSED"), ("EVT1", "IN_PROGRESS", "CLOSED")},
        {("EVT0", "x", "CLOSED"), ("EVT1", None, "CLOSED")},
        {("PRJ1", "EVT0", "CLOSED"), ("PRJ1", "EVT1", "CLOSED"), ("PRJ2", None, "ONGOING")},
    )
    r = api.patch(f"/api/v1/projects/{bare['id']}", json={"status": "CLOSED"}, headers=PM)
    assert r.status_code == 200, r.json()
    assert statuses() == (
        {("EVT0", "IN_PROGRESS", "CLOSED"), ("EVT1", "IN_PROGRESS", "CLOSED")},
        {("EVT0", "x", "CLOSED"), ("EVT1", None, "CLOSED")},
        {("PRJ1", "EVT0", "CLOSED"), ("PRJ1", "EVT1", "CLOSED"), ("PRJ2", None, "CLOSED")},
    )


def test_owner_reads_the_project_status_in_every_view(api, project):
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("a")))
    register(api, pr["id"], project["id"], project["evt0"])
    for view in ("R_V_REG_SUMMARY", "R_V_REG_VALUE", "R_V_REG_PROJECT_REVISION"):
        assert set(_as_owner(f"SELECT PROJECT_STATUS FROM {view}")) == {("ONGOING",)}


# --- INPUT_GROUP_NAME (P9zzs, ADR-0047) --------------------------------------------------------


def _zones(conn, system_code: str) -> list[tuple]:
    return [
        (v["REVISION_NAME"], v["INPUT_KEY"], v["ITEM_NAME"], v["INPUT_GROUP_NAME"])
        for v in _values(conn, system_code)
    ]


def test_input_group_name_is_the_zone_the_value_shows_in(api, admin_conn, project):
    pr = publish_system(
        api,
        "PRSYS",
        "PR",
        section(
            "common",
            text_input("a"),
            text_input("r1", inputGroup="Regression"),
            text_input("r2", inputGroup="Regression"),
            text_input("e1", inputGroup="Environment"),
        ),
        section("ud", text_input("b"), subcat="USER_DEFINED", name="Parts"),
    )
    r = register(api, pr["id"], project["id"], project["evt0"])
    register(api, pr["id"], project["id"], project["evt1"])  # no values: the blank row
    _save(
        api,
        r["id"],
        [
            {"inputKey": key, "item": None, "values": [key]}
            for key in ("a", "r1", "r2", "e1")
        ]
        + [{"inputKey": "b", "item": "P1", "values": ["y"]}],
        itemsAdded=[{"sectionKey": "ud", "name": "P1"}],
    )

    assert sorted(_zones(admin_conn, "PRSYS"), key=str) == sorted(
        [
            ("EVT0", "a", None, "Common"),
            ("EVT0", "b", "P1", "Parts"),
            ("EVT0", "e1", None, "Environment"),
            ("EVT0", "r1", None, "Regression"),
            ("EVT0", "r2", None, "Regression"),
            ("EVT1", None, None, None),
        ],
        key=str,
    )


def test_input_group_name_follows_the_version_the_registration_follows(
    api, admin_conn, project
):
    pr = publish_system(api, "PRSYS", "PR", section("common", text_input("a"), text_input("r")))
    r = register(api, pr["id"], project["id"], project["evt0"])
    _save(api, r["id"], [{"inputKey": "r", "item": None, "values": ["x"]}])
    v1 = _rows(admin_conn, "SELECT SYS_VERSION_ID FROM R_REGISTRATION WHERE REG_ID = :r",
               r=r["id"])[0]["SYS_VERSION_ID"]
    v2 = _new_version(
        api, pr["id"], section("common", text_input("a"), text_input("r", inputGroup="Regression"))
    )
    assert _zones(admin_conn, "PRSYS") == [("EVT0", "r", None, "Common")]  # still on v1
    _point(admin_conn, r["id"], v2)
    assert _zones(admin_conn, "PRSYS") == [("EVT0", "r", None, "Regression")]
    _point(admin_conn, r["id"], v1)
    assert _zones(admin_conn, "PRSYS") == [("EVT0", "r", None, "Common")]


def test_input_group_name_of_an_input_dropped_from_the_version_is_its_last_zone(
    api, admin_conn, project
):
    pr = publish_system(
        api, "PRSYS", "PR",
        section("common", text_input("a"), text_input("old", inputGroup="G1")),
    )
    r = register(api, pr["id"], project["id"], project["evt0"])
    _save(api, r["id"], [{"inputKey": "old", "item": None, "values": ["keep"]}])
    _new_version(
        api, pr["id"], section("common", text_input("a"), text_input("old", inputGroup="G2"))
    )
    v3 = _new_version(api, pr["id"], section("common", text_input("a")))
    _point(admin_conn, r["id"], v3)

    (row,) = _values(admin_conn, "PRSYS")
    assert (row["INPUT_KEY"], row["IN_VERSION_YN"], row["INPUT_GROUP_NAME"]) == ("old", "N", "G2")


def test_owner_reads_the_input_group_name(api, project):
    pr = publish_system(
        api, "PRSYS", "PR", section("common", text_input("a", inputGroup="Regression"))
    )
    r = register(api, pr["id"], project["id"], project["evt0"])
    _save(api, r["id"], [{"inputKey": "a", "item": None, "values": ["x"]}])
    assert _as_owner("SELECT INPUT_GROUP_NAME FROM R_V_REG_VALUE") == [("Regression",)]


def test_input_group_name_falls_back_to_common_and_skips_a_draft(api, admin_conn, project):
    pr = publish_system(
        api, "PRSYS", "PR",
        section("common", text_input("a"), text_input("old", inputGroup="G1")),
    )
    r = register(api, pr["id"], project["id"], project["evt0"])
    _save(api, r["id"], [{"inputKey": "old", "item": None, "values": ["keep"]}])
    _new_version(api, pr["id"], section("common", text_input("a"), text_input("old")))
    v3 = _new_version(api, pr["id"], section("common", text_input("a")))
    _point(admin_conn, r["id"], v3)
    assert _zones(admin_conn, "PRSYS") == [("EVT0", "old", None, "Common")]  # last: no group

    rd = api.post(f"/api/v1/admin/systems/{pr['id']}/draft", headers=ADMIN)
    assert rd.status_code == 201, rd.json()
    assert put_draft(
        api, pr["id"], section("common", text_input("a"), text_input("old", inputGroup="G3"))
    ).status_code == 200
    assert _zones(admin_conn, "PRSYS") == [("EVT0", "old", None, "Common")]  # Draft not read


def test_input_group_name_of_an_item_section_follows_its_name_in_the_version(
    api, admin_conn, project
):
    pr = publish_system(
        api, "PRSYS", "PR",
        section("common", text_input("a")),
        section("ud", text_input("b"), text_input("gone"), subcat="USER_DEFINED", name="Parts"),
    )
    r0 = register(api, pr["id"], project["id"], project["evt0"])
    r1 = register(api, pr["id"], project["id"], project["evt1"])
    for reg in (r0, r1):
        _save(
            api, reg["id"],
            [{"inputKey": "b", "item": "P1", "values": ["y"]},
             {"inputKey": "gone", "item": "P1", "values": ["z"]}],
            itemsAdded=[{"sectionKey": "ud", "name": "P1"}],
        )
    v2 = _new_version(
        api, pr["id"],
        section("common", text_input("a")),
        section("ud", text_input("b"), subcat="USER_DEFINED", name="Blocks"),
    )
    _point(admin_conn, r1["id"], v2)

    rows = [
        (v["REVISION_NAME"], v["INPUT_KEY"], v["IN_VERSION_YN"], v["SECTION_NAME"],
         v["INPUT_GROUP_NAME"])
        for v in _values(admin_conn, "PRSYS")
    ]
    assert sorted(rows) == [
        ("EVT0", "b", "Y", "Parts", "Parts"),
        ("EVT0", "gone", "Y", "Parts", "Parts"),
        ("EVT1", "b", "Y", "Blocks", "Blocks"),
        # an Input dropped from a Section still in the version: the row's SECTION_NAME
        ("EVT1", "gone", "N", "Blocks", "Blocks"),
    ]
