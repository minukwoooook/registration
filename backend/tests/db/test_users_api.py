"""GET /users?q=: user search for pickers (any signed-in user)."""

from tests.db.helpers import PM, add_user


def test_needs_a_user(api):
    assert api.get("/api/v1/users?q=a").status_code == 401


def test_searches_id_and_name(api, admin_conn):
    add_user(admin_conn, "kim01", "T1")
    r = api.get("/api/v1/users?q=KIM", headers=PM)
    assert r.status_code == 200
    assert r.json() == [
        {"userId": "kim01", "name": "name-kim01", "teamCode": "T1", "teamName": "team-T1"}
    ]
    assert [u["userId"] for u in api.get("/api/v1/users?q=name-pm", headers=PM).json()] == ["pm01"]


def test_returns_at_most_20(api, admin_conn):
    for i in range(25):
        add_user(admin_conn, f"bulk{i:02d}", "T")
    assert len(api.get("/api/v1/users?q=bulk", headers=PM).json()) == 20


def test_blank_query_returns_nothing(api):
    assert api.get("/api/v1/users?q=", headers=PM).json() == []
