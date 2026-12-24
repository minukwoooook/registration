"""/api/v1/ext/*: per-client API Tokens and the call record (P9zzv, ADR-0050).

The tokens are issued through the ADMIN API, like the S13 screen does: /admin/ext-tokens makes a
client with its first token, /admin/ext-clients/{id}/tokens issues another (재발급).
"""

import hashlib
from datetime import date

import pytest
from fastapi.testclient import TestClient

from app import clock
from app.api import ext_call_log
from app.main import create_app
from app.services import ext as ext_service
from tests.db.helpers import ADMIN, PM, add_user, make_settings

TOKENS = "/api/v1/admin/ext-tokens"
CLIENTS = "/api/v1/admin/ext-clients"
SYSTEMS = "/api/v1/ext/systems"
LEGACY_KEY = {"Authorization": "Bearer ext-token"}  # make_settings' EXTERNAL_API_TOKEN


@pytest.fixture(autouse=True)
def free_clock():
    yield
    clock.set_fixed(None)


def _issued(r) -> dict:
    assert r.status_code == 201, r.json()
    body = r.json()
    t = body["row"]["token"]
    return {
        "clientId": body["row"]["clientId"],
        "tokenId": t["tokenId"],
        "prefix": t["prefix"],
        "token": body["token"],
    }


def _client(api, name="Tool A", **body) -> dict:
    """A new SYSTEM client and its first token."""
    return _issued(api.post(TOKENS, json={"type": "SYSTEM", "name": name, **body}, headers=ADMIN))


def _issue(api, client_id: int, **body) -> dict:
    """Another token for the same client (재발급)."""
    return _issued(api.post(f"{CLIENTS}/{client_id}/tokens", json=body, headers=ADMIN))


def _bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _legacy_id(conn) -> int:
    with conn.cursor() as cur:
        cur.execute("SELECT CLIENT_ID FROM R_EXT_CLIENT WHERE CLIENT_TYPE = 'LEGACY'")
        return cur.fetchone()[0]


def _db_now(conn):
    with conn.cursor() as cur:
        cur.execute("SELECT CAST(SYSTIMESTAMP AS TIMESTAMP) FROM DUAL")
        return cur.fetchone()[0]


def _logs(conn) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT CLIENT_ID, TOKEN_ID, METHOD, PATH, ROUTE, QUERY_STRING, STATUS_CODE,"
            " DURATION_MS, RES_SIZE, ERROR_BODY, REQUESTED_AT, REQUEST_ID, REQUEST_HOST"
            " FROM R_EXT_CALL_LOG ORDER BY LOG_ID"
        )
        cols = [d[0].lower() for d in cur.description]
        return [dict(zip(cols, row, strict=True)) for row in cur.fetchall()]


def _ids(log: dict) -> tuple:
    return (log["client_id"], log["token_id"], log["status_code"])


def test_an_issued_token_opens_the_api_and_the_call_is_recorded(api, admin_conn):
    t = _client(api)
    before = _db_now(admin_conn)

    r = api.get(f"{SYSTEMS}?x=1&y=%ED%95%9C", headers=_bearer(t["token"]))

    after = _db_now(admin_conn)
    assert r.status_code == 200
    [log] = _logs(admin_conn)
    assert _ids(log) == (t["clientId"], t["tokenId"], 200)
    assert log["method"] == "GET"
    assert log["path"] == SYSTEMS
    assert log["route"] == SYSTEMS
    assert log["query_string"] == "x=1&y=%ED%95%9C"
    assert log["duration_ms"] >= 0
    assert log["res_size"] == len(r.content)
    assert log["error_body"] is None  # a success body is never stored
    assert before <= log["requested_at"] <= after  # the DB clock, at the start of the call
    assert log["request_id"] == r.headers["x-request-id"]
    assert log["request_host"] == "testserver"  # the Host the call came in on (P9zzx)


def test_the_host_the_call_came_in_on_is_recorded_with_its_port(api, admin_conn):
    t = _client(api)

    api.get(SYSTEMS, headers={**_bearer(t["token"]), "Host": "closed-host.example.net:8000"})

    [log] = _logs(admin_conn)
    assert log["request_host"] == "closed-host.example.net:8000"


def test_a_long_host_is_clipped_to_255_bytes(api, admin_conn):
    api.get(SYSTEMS, headers={**LEGACY_KEY, "Host": "h" * 300})

    [log] = _logs(admin_conn)
    assert log["request_host"] == "h" * 255


def test_the_route_is_the_template_not_the_path(api, admin_conn):
    t = _client(api)

    api.get(f"{SYSTEMS}/NOPE/inputs", headers=_bearer(t["token"]))

    [log] = _logs(admin_conn)
    assert log["path"] == f"{SYSTEMS}/NOPE/inputs"
    assert log["route"] == f"{SYSTEMS}/{{system_code}}/inputs"


def test_a_path_with_no_endpoint_is_a_404_without_route_or_client(api, admin_conn):
    t = _client(api)

    r = api.get("/api/v1/ext/nothing-here", headers=_bearer(t["token"]))

    assert r.status_code == 404
    [log] = _logs(admin_conn)
    assert (log["route"], log["client_id"], log["status_code"]) == (None, None, 404)
    assert log["error_body"] == r.text


def test_the_token_is_stored_as_a_hash_and_ciphertext_only(api, admin_conn):
    t = _client(api)

    with admin_conn.cursor() as cur:
        cur.execute("SELECT TOKEN_HASH, TOKEN_ENC, TOKEN_PREFIX FROM R_EXT_TOKEN")
        [(stored, enc, prefix)] = cur.fetchall()
    assert stored == hashlib.sha256(t["token"].encode()).hexdigest()
    assert enc and t["token"] not in enc
    assert prefix == t["token"][:12] == t["prefix"]
    assert t["token"] not in api.get(TOKENS, headers=ADMIN).text


def test_a_revoked_token_is_401_and_recorded_against_its_client(api, admin_conn):
    t = _client(api)
    r = api.post(f"{CLIENTS}/{t['clientId']}/tokens/{t['tokenId']}/revoke", headers=ADMIN)
    assert r.status_code == 204

    r = api.get(SYSTEMS, headers=_bearer(t["token"]))

    assert r.status_code == 401
    assert r.json()["code"] == "UNAUTHENTICATED"
    [log] = _logs(admin_conn)
    assert _ids(log) == (t["clientId"], t["tokenId"], 401)
    assert '"UNAUTHENTICATED"' in log["error_body"]


def test_a_token_works_through_its_expiry_date_and_its_401_after_is_recorded(api, admin_conn):
    clock.set_fixed(date(2026, 12, 23))
    t = _client(api, expiresOn="2026-12-31")

    clock.set_fixed(date(2026, 12, 31))
    assert api.get(SYSTEMS, headers=_bearer(t["token"])).status_code == 200
    clock.set_fixed(date(2027, 1, 1))
    assert api.get(SYSTEMS, headers=_bearer(t["token"])).status_code == 401

    assert [_ids(log) for log in _logs(admin_conn)] == [
        (t["clientId"], t["tokenId"], 200),
        (t["clientId"], t["tokenId"], 401),
    ]


def test_a_client_out_of_use_refuses_its_tokens_and_records_who_called(api, admin_conn):
    t = _client(api)

    assert (
        api.patch(f"{CLIENTS}/{t['clientId']}", json={"use": False}, headers=ADMIN).status_code
        == 204
    )
    assert api.get(SYSTEMS, headers=_bearer(t["token"])).status_code == 401
    api.patch(f"{CLIENTS}/{t['clientId']}", json={"use": True}, headers=ADMIN)
    assert api.get(SYSTEMS, headers=_bearer(t["token"])).status_code == 200

    assert [_ids(log) for log in _logs(admin_conn)] == [
        (t["clientId"], t["tokenId"], 401),
        (t["clientId"], t["tokenId"], 200),
    ]


def test_two_tokens_of_one_client_both_work_and_revoking_one_keeps_the_other(api):
    old = _client(api)
    new = _issue(api, old["clientId"])
    api.post(f"{CLIENTS}/{old['clientId']}/tokens/{old['tokenId']}/revoke", headers=ADMIN)

    assert api.get(SYSTEMS, headers=_bearer(old["token"])).status_code == 401
    assert api.get(SYSTEMS, headers=_bearer(new["token"])).status_code == 200


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Bearer reg_unknown"},
        {"Authorization": "Bearer "},
        {"Authorization": "bearer ext-token"},
        {"X-User-Id": "pm01"},  # a portal user is not a caller
    ],
)
def test_an_unknown_or_missing_token_is_401_recorded_without_a_client(api, admin_conn, headers):
    r = api.get(SYSTEMS, headers=headers)

    assert r.status_code == 401
    [log] = _logs(admin_conn)
    assert _ids(log) == (None, None, 401)
    assert '"UNAUTHENTICATED"' in log["error_body"]


def test_no_token_text_is_stored_in_the_record(api, admin_conn):
    t = _client(api)
    api.get(SYSTEMS, headers=_bearer(t["token"]))
    api.get(SYSTEMS, headers={"Authorization": "Bearer reg_leaked_guess"})

    for log in _logs(admin_conn):
        assert t["token"] not in str(log.values())
        assert "reg_leaked_guess" not in str(log.values())


def test_the_shared_key_is_the_legacy_client_while_it_is_in_use(api, admin_conn):
    legacy = _legacy_id(admin_conn)

    assert api.get(SYSTEMS, headers=LEGACY_KEY).status_code == 200
    r = api.patch(f"{CLIENTS}/{legacy}", json={"use": False}, headers=ADMIN)
    assert r.status_code == 204
    assert api.get(SYSTEMS, headers=LEGACY_KEY).status_code == 401

    assert [_ids(log) for log in _logs(admin_conn)] == [(legacy, None, 200), (legacy, None, 401)]


def test_without_the_legacy_row_the_shared_key_is_401_not_500(api, admin_conn):
    legacy = _legacy_id(admin_conn)
    with admin_conn.cursor() as cur:
        cur.execute("UPDATE R_EXT_CLIENT SET CLIENT_TYPE = 'GONE' WHERE CLIENT_ID = :i", i=legacy)
    admin_conn.commit()
    try:
        assert api.get(SYSTEMS, headers=LEGACY_KEY).status_code == 401
        assert api.get(SYSTEMS, headers=_bearer("reg_unknown")).status_code == 401
    finally:
        with admin_conn.cursor() as cur:
            cur.execute(
                "UPDATE R_EXT_CLIENT SET CLIENT_TYPE = 'LEGACY' WHERE CLIENT_ID = :i", i=legacy
            )
        admin_conn.commit()


def test_without_a_configured_shared_key_only_tokens_open_the_api(admin_conn):
    add_user(admin_conn, "adm01", "DESIGN_SYS", admin=True)
    settings = make_settings()
    settings.external_api_token = ""
    with TestClient(create_app(settings)) as client:
        t = _client(client)
        assert client.get(SYSTEMS, headers=_bearer(t["token"])).status_code == 200
        assert client.get(SYSTEMS, headers={"Authorization": "Bearer "}).status_code == 401
        assert client.get(SYSTEMS, headers={"Authorization": "Bearer"}).status_code == 401


def test_without_the_token_key_issued_tokens_still_open_the_api(api, admin_conn):
    t = _client(api)
    settings = make_settings()
    settings.ext_token_key = ""
    with TestClient(create_app(settings)) as client:
        assert client.get(SYSTEMS, headers=_bearer(t["token"])).status_code == 200


def test_an_error_body_is_recorded_for_4xx(api, admin_conn):
    t = _client(api)

    r400 = api.get(f"{SYSTEMS}/X/registrations?status=BAD", headers=_bearer(t["token"]))
    r404 = api.get(f"{SYSTEMS}/NOPE/inputs", headers=_bearer(t["token"]))

    assert (r400.status_code, r404.status_code) == (400, 404)
    assert [log["error_body"] for log in _logs(admin_conn)] == [r400.text, r404.text]


def test_an_unhandled_error_is_a_500_recorded_without_a_body(admin_conn, monkeypatch):
    """The outermost handler writes that body, so the record has none: the app log has the cause
    under the same request ID (erd.md → EXT_CALL_LOG)."""
    add_user(admin_conn, "adm01", "DESIGN_SYS", admin=True)

    def broken(conn):
        raise RuntimeError("boom")

    monkeypatch.setattr(ext_service, "system_list", broken)
    with TestClient(create_app(make_settings()), raise_server_exceptions=False) as client:
        t = _client(client)
        r = client.get(SYSTEMS, headers=_bearer(t["token"]))

    assert r.status_code == 500
    [log] = _logs(admin_conn)
    assert _ids(log) == (t["clientId"], t["tokenId"], 500)
    assert log["error_body"] is None


def test_a_long_query_string_is_clipped_to_4000_bytes(api, admin_conn):
    t = _client(api)

    api.get(f"{SYSTEMS}?q={'a' * 5000}", headers=_bearer(t["token"]))

    [log] = _logs(admin_conn)
    assert log["query_string"] == ("q=" + "a" * 5000)[:4000]


def test_a_preflight_is_not_recorded(api, admin_conn):
    r = api.options(
        SYSTEMS,
        headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET"},
    )

    assert r.status_code == 200
    assert _logs(admin_conn) == []


def test_other_paths_are_not_recorded(api, admin_conn):
    api.get("/api/v1/me", headers=PM)
    api.post("/internal/jobs/recompute-status", headers={"Authorization": "Bearer test-token"})

    assert _logs(admin_conn) == []


def test_a_failed_record_does_not_change_the_answer(api, admin_conn, monkeypatch, caplog):
    t = _client(api)

    def broken(*args, **kwargs):
        raise RuntimeError("record table is gone")

    monkeypatch.setattr(ext_call_log.ext_clients, "insert_call", broken)
    r = api.get(SYSTEMS, headers=_bearer(t["token"]))

    assert r.status_code == 200
    assert _logs(admin_conn) == []
    assert "ext call record failed" in caplog.text


def test_the_request_log_line_names_the_client(api, caplog):
    t = _client(api)
    caplog.set_level("INFO", logger="app.request")

    api.get(SYSTEMS, headers=_bearer(t["token"]))

    assert f"user=ext-client:{t['clientId']}" in caplog.text
