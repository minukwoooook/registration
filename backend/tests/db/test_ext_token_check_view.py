"""Token check view V_EXT_TOKEN_CHECK for other Systems' REST APIs (P9zzw, ADR-0051, erd.md 7)."""

from app.services.ext_auth import authenticate, token_hash
from tests.db.helpers import ADMIN, add_user

TOKENS = "/api/v1/admin/ext-tokens"
CLIENTS = "/api/v1/admin/ext-clients"
COLUMNS = [
    "TOKEN_HASH",
    "TOKEN_ID",
    "CLIENT_ID",
    "CLIENT_TYPE",
    "CLIENT_NAME",
    "USER_ID",
    "OWNER_ID",
    "EXPIRES_ON",
]


def _issue(api, **body) -> tuple[int, int, str]:
    r = api.post(TOKENS, json={"type": "SYSTEM", "name": "Tool A", **body}, headers=ADMIN)
    assert r.status_code == 201, r.json()
    out = r.json()
    return out["row"]["clientId"], out["row"]["token"]["tokenId"], out["token"]


def _check(conn, token: str) -> list[dict]:
    """What another System runs: hash the token in SQL and look it up."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT * FROM R_V_EXT_TOKEN_CHECK"
            " WHERE TOKEN_HASH = LOWER(RAWTOHEX(STANDARD_HASH(:token, 'SHA256')))",
            token=token,
        )
        names = [d[0] for d in cur.description]
        return [dict(zip(names, r, strict=True)) for r in cur.fetchall()]


def _expires(conn, token_id: int, days_from_db_today: int) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_EXT_TOKEN SET EXPIRES_ON = TRUNC(SYSDATE) + :d WHERE TOKEN_ID = :t",
            d=days_from_db_today,
            t=token_id,
        )
    conn.commit()


def test_a_valid_token_gives_its_client(api, admin_conn):
    add_user(admin_conn, "own01", "SOC_DEV")
    cid, tid, token = _issue(api, ownerId="own01", expiresOn="2099-12-31")

    [row] = _check(admin_conn, token)

    assert row["TOKEN_HASH"] == token_hash(token)
    assert (row["TOKEN_ID"], row["CLIENT_ID"]) == (tid, cid)
    assert (row["CLIENT_TYPE"], row["CLIENT_NAME"], row["USER_ID"], row["OWNER_ID"]) == (
        "SYSTEM",
        "Tool A",
        None,
        "own01",
    )
    assert row["EXPIRES_ON"].date().isoformat() == "2099-12-31"


def test_a_user_token_carries_its_user(api, admin_conn):
    add_user(admin_conn, "u01", "SOC_DEV")
    _, _, token = _issue(api, type="USER", name="스크립트", userId="u01")

    [row] = _check(admin_conn, token)

    assert (row["CLIENT_TYPE"], row["USER_ID"], row["OWNER_ID"]) == ("USER", "u01", "u01")
    assert row["EXPIRES_ON"] is None


def test_the_sql_hash_matches_the_backend_hash(admin_conn):
    token = "reg_example-Token_0123456789"
    with admin_conn.cursor() as cur:
        cur.execute("SELECT LOWER(RAWTOHEX(STANDARD_HASH(:t, 'SHA256'))) FROM DUAL", t=token)
        [(sql_hash,)] = cur.fetchall()
    assert sql_hash == token_hash(token)


def test_a_token_is_valid_through_its_expiry_date(api, admin_conn):
    _, today, token_today = _issue(api, name="Today")
    _, past, token_past = _issue(api, name="Yesterday")
    _expires(admin_conn, today, 0)
    _expires(admin_conn, past, -1)

    assert len(_check(admin_conn, token_today)) == 1
    assert _check(admin_conn, token_past) == []


def test_a_revoked_token_is_not_there(api, admin_conn):
    cid, tid, token = _issue(api)
    assert api.post(f"{CLIENTS}/{cid}/tokens/{tid}/revoke", headers=ADMIN).status_code == 204

    assert _check(admin_conn, token) == []


def test_a_client_out_of_use_hides_its_tokens_until_back_in_use(api, admin_conn):
    cid, _, token = _issue(api)

    assert api.patch(f"{CLIENTS}/{cid}", json={"use": False}, headers=ADMIN).status_code == 204
    assert _check(admin_conn, token) == []
    assert api.patch(f"{CLIENTS}/{cid}", json={"use": True}, headers=ADMIN).status_code == 204
    assert len(_check(admin_conn, token)) == 1


def test_an_unknown_token_is_not_there(api, admin_conn):
    _issue(api)
    assert _check(admin_conn, "reg_not-a-token") == []


def test_a_token_row_of_the_shared_key_client_is_not_there(admin_conn):
    # The API cannot make one (LEGACY_READ_ONLY); the view still leaves it out. This is the one
    # case where it differs from authenticate(), which would take such a row.
    token = "reg_legacy-row-made-by-hand"
    with admin_conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_EXT_TOKEN (CLIENT_ID, TOKEN_HASH, TOKEN_PREFIX)"
            " SELECT CLIENT_ID, :h, :p FROM R_EXT_CLIENT WHERE CLIENT_TYPE = 'LEGACY'",
            h=token_hash(token),
            p=token[:12],
        )
        assert cur.rowcount == 1
    admin_conn.commit()

    assert _check(admin_conn, token) == []


def test_the_view_agrees_with_our_own_authentication(api, admin_conn):
    """For every state a token can be in, the view has a row exactly when our API lets it in."""
    add_user(admin_conn, "leaver", "SOC_DEV")
    tokens: dict[str, str] = {}
    for name in ("valid", "today", "yesterday", "revoked", "off", "revoked+off"):
        cid, tid, tokens[name] = _issue(api, name=name)
        if name == "today":
            _expires(admin_conn, tid, 0)
        if name == "yesterday":
            _expires(admin_conn, tid, -1)
        if name.startswith("revoked"):
            assert (
                api.post(f"{CLIENTS}/{cid}/tokens/{tid}/revoke", headers=ADMIN).status_code == 204
            )
        if name.endswith("off"):
            assert (
                api.patch(f"{CLIENTS}/{cid}", json={"use": False}, headers=ADMIN).status_code == 204
            )
    _, _, tokens["user gone from HR"] = _issue(api, type="USER", name="Leaver", userId="leaver")
    with admin_conn.cursor() as cur:
        cur.execute("DELETE FROM DEV_HR_USER WHERE USER_ID = 'leaver'")
        cur.execute("SELECT TRUNC(SYSDATE) FROM DUAL")
        db_today = cur.fetchone()[0].date()
    admin_conn.commit()

    in_view = {name: len(_check(admin_conn, t)) == 1 for name, t in tokens.items()}
    let_in = {
        name: authenticate(admin_conn, f"Bearer {t}", "", db_today).ok for name, t in tokens.items()
    }

    assert in_view == let_in
    assert in_view == {
        "valid": True,
        "today": True,
        "yesterday": False,
        "revoked": False,
        "off": False,
        "revoked+off": False,
        "user gone from HR": True,
    }


def test_the_view_has_only_the_contract_columns(admin_conn):
    with admin_conn.cursor() as cur:
        cur.execute(
            "SELECT COLUMN_NAME FROM USER_TAB_COLUMNS"
            " WHERE TABLE_NAME = 'R_V_EXT_TOKEN_CHECK' ORDER BY COLUMN_ID"
        )
        assert [c for (c,) in cur.fetchall()] == COLUMNS
