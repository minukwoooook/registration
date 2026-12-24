"""ADMIN API for S13 API Token 관리 (P9zzv, ADR-0050): the token table, issue, reissue, reveal,
revoke and the client edit."""

from datetime import date

import pytest
from fastapi.testclient import TestClient

from app import clock
from app.main import create_app
from tests.db.helpers import ADMIN, PM, add_user, make_settings

TOKENS = "/api/v1/admin/ext-tokens"
CLIENTS = "/api/v1/admin/ext-clients"
SYSTEMS = "/api/v1/ext/systems"


@pytest.fixture(autouse=True)
def free_clock():
    yield
    clock.set_fixed(None)


def _create(api, **body):
    return api.post(TOKENS, json=body, headers=ADMIN)


def _new(api, **body) -> dict:
    r = _create(api, **{"type": "SYSTEM", "name": "Tool A", **body})
    assert r.status_code == 201, r.json()
    return r.json()


def _reissue(api, client_id: int, **body):
    return api.post(f"{CLIENTS}/{client_id}/tokens", json=body, headers=ADMIN)


def _rows(api) -> list[dict]:
    r = api.get(TOKENS, headers=ADMIN)
    assert r.status_code == 200
    return r.json()


def _reasons(r) -> list[tuple[str, str]]:
    return [(f["field"], f["reason"]) for f in r.json()["fields"]]


def _views(conn) -> int:
    with conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM R_EXT_TOKEN_VIEW")
        return cur.fetchone()[0]


def _ids(rows) -> list[tuple]:
    return [(r["name"], r["token"]["tokenId"] if r["token"] else None) for r in rows]


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", TOKENS),
        ("post", TOKENS),
        ("patch", f"{CLIENTS}/1"),
        ("post", f"{CLIENTS}/1/tokens"),
        ("post", f"{CLIENTS}/1/tokens/1/reveal"),
        ("post", f"{CLIENTS}/1/tokens/1/revoke"),
    ],
)
def test_only_an_admin_may_call(api, method, path):
    assert getattr(api, method)(path, headers=PM).status_code == 403


def test_one_row_per_token_legacy_first_then_systems_then_users_by_name(api):
    zeta = _new(api, name="Zeta")
    alpha = _new(api, name="Alpha", ownerId="pm01")
    alpha2 = _reissue(api, alpha["row"]["clientId"]).json()
    me = _new(api, type="USER", name="Me", userId="pm01")

    rows = _rows(api)

    tid = lambda x: x["row"]["token"]["tokenId"]  # noqa: E731
    assert [(r["type"], _ids([r])[0]) for r in rows] == [
        ("LEGACY", (rows[0]["name"], None)),
        ("SYSTEM", ("Alpha", tid(alpha2))),  # newest first within a client
        ("SYSTEM", ("Alpha", tid(alpha))),
        ("SYSTEM", ("Zeta", tid(zeta))),
        ("USER", ("Me", tid(me))),
    ]
    a = rows[1]
    assert (a["ownerId"], a["ownerName"], a["use"]) == ("pm01", "name-pm01", True)
    assert a["token"]["state"] == "VALID" and a["token"]["viewable"] is True
    assert a["token"]["lastCalledAt"] is None and a["token"]["createdBy"] == "adm01"
    m = rows[4]
    assert (m["userId"], m["userName"], m["ownerId"], m["userMissing"]) == (
        "pm01",
        "name-pm01",
        "pm01",
        False,
    )


def test_issuing_returns_the_token_once_with_its_row(api):
    clock.set_fixed(date(2026, 12, 23))
    out = _new(api, expiresOn="2027-01-31", description="빌드")

    assert out["token"].startswith("reg_")
    assert out["row"]["token"]["prefix"] == out["token"][:12]
    assert out["row"]["token"]["expiresOn"] == "2027-01-31"
    assert out["row"]["description"] == "빌드"
    assert out["token"] not in api.get(TOKENS, headers=ADMIN).text


def test_a_user_client_needs_a_known_user(api):
    assert _reasons(_create(api, type="USER", name="X")) == [("userId", "MISSING_ATTR")]
    assert _reasons(_create(api, type="USER", name="X", userId="ghost")) == [
        ("userId", "UNKNOWN_USER")
    ]
    assert [r["type"] for r in _rows(api)] == ["LEGACY"]  # nothing was made


def test_a_user_client_keeps_its_user_as_owner(api):
    out = _new(api, type="USER", name="Me", userId="pm01", ownerId="adm01")

    assert out["row"]["ownerId"] == "pm01"


def test_a_user_gone_from_hr_is_flagged_not_blocked(api, admin_conn):
    add_user(admin_conn, "leaver", "SOC_DEV")
    out = _new(api, type="USER", name="Leaver", userId="leaver")
    with admin_conn.cursor() as cur:
        cur.execute("DELETE FROM DEV_HR_USER WHERE USER_ID = 'leaver'")
    admin_conn.commit()

    [row] = [r for r in _rows(api) if r["name"] == "Leaver"]

    assert row["userMissing"] is True and row["userName"] is None
    assert api.get(SYSTEMS, headers={"Authorization": f"Bearer {out['token']}"}).status_code == 200


@pytest.mark.parametrize(
    ("body", "reasons"),
    [
        ({"type": "LEGACY", "name": "X"}, [("type", "BAD_VALUE")]),
        ({"type": "NOPE", "name": "X"}, [("type", "BAD_VALUE")]),
        ({"type": "SYSTEM", "name": "   "}, [("name", "MISSING_ATTR")]),
        ({"type": "SYSTEM", "name": "가" * 67}, [("name", "TOO_LONG")]),  # 201 bytes
        ({"type": "SYSTEM", "name": "X", "description": "가" * 334}, [("description", "TOO_LONG")]),
    ],
)
def test_a_bad_client_is_400_and_makes_nothing(api, body, reasons):
    r = _create(api, **body)

    assert r.status_code == 400
    assert r.json()["code"] == "VALIDATION_FAILED"
    assert _reasons(r) == reasons
    assert [x["type"] for x in _rows(api)] == ["LEGACY"]


def test_the_name_is_trimmed_and_200_bytes_fit(api):
    assert _new(api, name="  Tool B  ")["row"]["name"] == "Tool B"
    assert _create(api, type="SYSTEM", name="가" * 66).status_code == 201  # 198 bytes


def test_a_past_expiry_is_400_and_today_is_allowed(api):
    clock.set_fixed(date(2026, 12, 23))

    r = _create(api, type="SYSTEM", name="X", expiresOn="2026-12-22")
    assert r.status_code == 400
    assert _reasons(r) == [("expiresOn", "PAST_DATE")]
    out = _new(api, expiresOn="2026-12-23")
    assert out["row"]["token"]["expiresOn"] == "2026-12-23"
    r = _reissue(api, out["row"]["clientId"], expiresOn="2026-12-01")
    assert _reasons(r) == [("expiresOn", "PAST_DATE")]


def test_reissue_adds_a_token_and_keeps_the_old_one(api):
    first = _new(api)
    cid = first["row"]["clientId"]

    r = _reissue(api, cid)

    assert r.status_code == 201
    second = r.json()
    assert second["token"] != first["token"]
    states = [x["token"]["state"] for x in _rows(api) if x["clientId"] == cid]
    assert states == ["VALID", "VALID"]


def test_patch_changes_only_what_is_sent(api):
    cid = _new(api, ownerId="pm01", description="old")["row"]["clientId"]

    r = api.patch(f"{CLIENTS}/{cid}", json={"description": "new"}, headers=ADMIN)

    assert r.status_code == 204
    [row] = [x for x in _rows(api) if x["clientId"] == cid]
    assert (row["name"], row["ownerId"], row["description"], row["use"]) == (
        "Tool A",
        "pm01",
        "new",
        True,
    )


def test_unknown_ids_are_404(api):
    assert api.patch(f"{CLIENTS}/999999", json={"use": False}, headers=ADMIN).status_code == 404
    assert _reissue(api, 999999).status_code == 404
    out = _new(api)
    cid, tid = out["row"]["clientId"], out["row"]["token"]["tokenId"]
    other = _new(api, name="B")["row"]["clientId"]
    for action in ("reveal", "revoke"):
        for client_id, token_id in ((other, tid), (cid, 999999)):
            url = f"{CLIENTS}/{client_id}/tokens/{token_id}/{action}"
            assert api.post(url, headers=ADMIN).status_code == 404


def test_the_legacy_client_takes_only_use_and_no_tokens(api):
    legacy = _rows(api)[0]["clientId"]

    r = api.patch(f"{CLIENTS}/{legacy}", json={"name": "renamed"}, headers=ADMIN)
    assert r.status_code == 400
    assert _reasons(r) == [("name", "LEGACY_READ_ONLY")]
    r = _reissue(api, legacy)
    assert r.status_code == 400
    assert _reasons(r) == [("client", "LEGACY_READ_ONLY")]
    assert api.patch(f"{CLIENTS}/{legacy}", json={"use": False}, headers=ADMIN).status_code == 204
    assert _rows(api)[0]["use"] is False


def test_reveal_gives_the_token_and_records_who_saw_it(api, admin_conn, caplog):
    out = _new(api)
    cid, tid = out["row"]["clientId"], out["row"]["token"]["tokenId"]
    caplog.set_level("INFO")

    r = api.post(f"{CLIENTS}/{cid}/tokens/{tid}/reveal", headers=ADMIN)

    assert r.status_code == 200
    assert r.json() == {"token": out["token"]}
    with admin_conn.cursor() as cur:
        cur.execute("SELECT TOKEN_ID, VIEWED_BY, VIEWED_AT FROM R_EXT_TOKEN_VIEW")
        [(viewed, by, at)] = cur.fetchall()
    assert (viewed, by) == (tid, "adm01") and at is not None
    assert f"token {tid} viewed" in caplog.text
    assert out["token"] not in caplog.text


def test_a_revoked_token_cannot_be_viewed(api, admin_conn):
    out = _new(api)
    cid, tid = out["row"]["clientId"], out["row"]["token"]["tokenId"]
    api.post(f"{CLIENTS}/{cid}/tokens/{tid}/revoke", headers=ADMIN)

    r = api.post(f"{CLIENTS}/{cid}/tokens/{tid}/reveal", headers=ADMIN)

    assert r.status_code == 409
    assert _reasons(r) == [("token", "REVOKED")]
    [row] = [x for x in _rows(api) if x["clientId"] == cid]
    assert row["token"]["viewable"] is False
    assert api.post(f"{CLIENTS}/{cid}/tokens/{tid}/reveal", headers=PM).status_code == 403
    assert _views(admin_conn) == 0


def test_without_the_token_key_nothing_is_issued_or_shown(api, admin_conn):
    out = _new(api)
    cid, tid = out["row"]["clientId"], out["row"]["token"]["tokenId"]
    settings = make_settings()
    settings.ext_token_key = ""
    with TestClient(create_app(settings)) as client:
        r = client.post(TOKENS, json={"type": "SYSTEM", "name": "X"}, headers=ADMIN)
        assert (r.status_code, _reasons(r)) == (409, [("token", "TOKEN_KEY_MISSING")])
        r = client.post(f"{CLIENTS}/{cid}/tokens", json={}, headers=ADMIN)
        assert (r.status_code, _reasons(r)) == (409, [("token", "TOKEN_KEY_MISSING")])
        r = client.post(f"{CLIENTS}/{cid}/tokens/{tid}/reveal", headers=ADMIN)
        assert (r.status_code, _reasons(r)) == (409, [("token", "TOKEN_KEY_MISSING")])
    # neither "X" nor a second token for "Tool A" was made, and nothing was viewed
    assert [x["name"] for x in _rows(api)][1:] == ["Tool A"]
    assert _views(admin_conn) == 0


def test_responses_with_the_token_text_are_not_stored(api):
    out = _new(api)
    cid, tid = out["row"]["clientId"], out["row"]["token"]["tokenId"]
    responses = [
        _create(api, type="SYSTEM", name="Tool B"),
        _reissue(api, cid),
        api.post(f"{CLIENTS}/{cid}/tokens/{tid}/reveal", headers=ADMIN),
    ]
    assert [r.status_code for r in responses] == [201, 201, 200]
    assert [r.headers.get("cache-control") for r in responses] == ["no-store"] * 3


def test_a_token_under_another_key_cannot_be_shown_but_still_works(api, admin_conn):
    from cryptography.fernet import Fernet

    out = _new(api)
    cid, tid = out["row"]["clientId"], out["row"]["token"]["tokenId"]
    settings = make_settings()
    settings.ext_token_key = Fernet.generate_key().decode()
    with TestClient(create_app(settings)) as client:
        r = client.post(f"{CLIENTS}/{cid}/tokens/{tid}/reveal", headers=ADMIN)
        assert (r.status_code, _reasons(r)) == (409, [("token", "TOKEN_UNREADABLE")])
        assert _views(admin_conn) == 0
        bearer = {"Authorization": f"Bearer {out['token']}"}
        assert client.get(SYSTEMS, headers=bearer).status_code == 200


def test_token_states(api):
    clock.set_fixed(date(2026, 12, 23))
    revoked = _new(api)
    cid = revoked["row"]["clientId"]
    _reissue(api, cid, expiresOn="2026-12-23")
    _reissue(api, cid)
    api.post(f"{CLIENTS}/{cid}/tokens/{revoked['row']['token']['tokenId']}/revoke", headers=ADMIN)
    clock.set_fixed(date(2026, 12, 24))

    states = [x["token"]["state"] for x in _rows(api) if x["clientId"] == cid]

    assert states == ["VALID", "EXPIRED", "REVOKED"]


def test_revoke_keeps_the_first_time(api, admin_conn):
    out = _new(api)
    cid, tid = out["row"]["clientId"], out["row"]["token"]["tokenId"]

    assert api.post(f"{CLIENTS}/{cid}/tokens/{tid}/revoke", headers=ADMIN).status_code == 204
    [first] = [x["token"] for x in _rows(api) if x["clientId"] == cid]
    assert api.post(f"{CLIENTS}/{cid}/tokens/{tid}/revoke", headers=ADMIN).status_code == 204
    [again] = [x["token"] for x in _rows(api) if x["clientId"] == cid]

    assert first["state"] == "REVOKED" and first["revokedBy"] == "adm01"
    assert again["revokedAt"] == first["revokedAt"]


def test_last_called_at_counts_calls_that_got_through(api, admin_conn):
    out = _new(api)
    cid, tid = out["row"]["clientId"], out["row"]["token"]["tokenId"]
    bearer = {"Authorization": f"Bearer {out['token']}"}

    api.get(SYSTEMS, headers=bearer)
    with admin_conn.cursor() as cur:
        cur.execute("SELECT MAX(REQUESTED_AT) FROM R_EXT_CALL_LOG")
        [(ok_at,)] = cur.fetchall()
    api.post(f"{CLIENTS}/{cid}/tokens/{tid}/revoke", headers=ADMIN)
    assert api.get(SYSTEMS, headers=bearer).status_code == 401  # recorded, but not a "call"

    [row] = [x for x in _rows(api) if x["clientId"] == cid]
    assert row["token"]["lastCalledAt"].startswith(ok_at.isoformat(timespec="seconds"))


def test_the_legacy_row_shows_its_last_call(api, admin_conn):
    api.get(SYSTEMS, headers={"Authorization": "Bearer ext-token"})

    legacy = _rows(api)[0]

    assert legacy["type"] == "LEGACY" and legacy["token"] is None
    assert legacy["lastCalledAt"] is not None


def test_a_client_out_of_use_still_gets_tokens(api):
    cid = _new(api)["row"]["clientId"]
    api.patch(f"{CLIENTS}/{cid}", json={"use": False}, headers=ADMIN)

    r = _reissue(api, cid)

    assert r.status_code == 201
    bearer = {"Authorization": f"Bearer {r.json()['token']}"}
    assert api.get(SYSTEMS, headers=bearer).status_code == 401
