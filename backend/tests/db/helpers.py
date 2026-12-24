"""Helpers shared by API-level DB tests."""

from app.config import Settings
from tests.db.conftest import TEST_DB

PM = {"X-User-Id": "pm01"}
ADMIN = {"X-User-Id": "adm01"}
# A fixed Fernet key for the tests (never a real one).
TEST_TOKEN_KEY = "dGVzdC1vbmx5LWtleS0wMTIzNDU2Nzg5YWJjZGVmMDE="


def make_settings() -> Settings:
    return Settings(
        db_dsn=TEST_DB["dsn"],
        db_user=TEST_DB["user"],
        db_password=TEST_DB["password"],
        internal_api_token="test-token",
        external_api_token="ext-token",  # /api/v1/ext (ADR-0041)
        ext_token_key=TEST_TOKEN_KEY,  # API Token text encryption (ADR-0050)
        dev_plugins_enabled=True,  # the fake plugin (app.actions.dev_fake)
        mail_allowed_domains="samsung.com, @example.com",
        sync_workers=0,  # tests run Sync attempts themselves (sync_runner.run)
    )


def create_query(api, purpose: str, sql: str) -> int:
    r = api.post("/api/v1/admin/queries", json={"purpose": purpose, "sqlText": sql}, headers=ADMIN)
    assert r.status_code == 201, r.json()
    return r.json()["id"]


def create_subcat(api, code: str, *, need_revision: bool) -> None:
    """A listed type (User Defined comes from the migration)."""
    body = {"typeCode": code, "typeName": code, "needRevision": need_revision}
    body["listQueryId"] = create_query(api, "SUBCAT_LIST", "SELECT 'CPU' VALUE FROM DUAL")
    r = api.post("/api/v1/admin/subcat-types", json=body, headers=ADMIN)
    assert r.status_code == 201, r.json()


def create_system(api, code: str = "SYS1", scope: str = "PR", *, group: str = "Core") -> dict:
    body = {"systemCode": code, "systemName": f"{code} name", "scope": scope, "systemGroup": group}
    r = api.post("/api/v1/admin/systems", json=body, headers=ADMIN)
    assert r.status_code == 201, r.json()
    return r.json()


def put_draft(api, system_id: int, *sections):
    return api.put(
        f"/api/v1/admin/systems/{system_id}/draft",
        json={"sections": list(sections)},
        headers=ADMIN,
    )


def text_input(key: str, **kw) -> dict:
    return {"inputKey": key, "type": "TEXT", "label": key, **kw}


def section(key: str, *inputs, subcat: str | None = None, name: str | None = None) -> dict:
    return {
        "sectionKey": key,
        "name": name or key,
        "subcatType": subcat,
        "minItems": 0 if subcat is None else 1,
        "inputs": list(inputs),
    }


def add_erp_project(
    conn,
    code: str,
    name: str | None,
    *,
    product_type: str | None = "SOC",
    plm_code: str | None = None,
    plm_name: str | None = "Platform",
    pra_date: str | None = None,
    milestones: list[tuple[str, str, str]] = (),
) -> None:
    """A stub ERP Project row with (revision, ms_code, 'YYYY-MM-DD') milestones.

    PLM_CODE is unique in the ERP table (PROJECT_CODE repeats), so it defaults to PLM-<code>."""
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO DEV_ERP_PROJECT (PROJECT_CODE, PROJECT_NAME, PLM_CODE, PLM_NAME,"
            " PRODUCT_TYPE, PRA_DATE)"
            " VALUES (:c, :n, :pc, :pn, :pt, TO_DATE(:pra, 'YYYY-MM-DD'))",
            c=code,
            n=name,
            pc=plm_code or f"PLM-{code}",
            pn=plm_name,
            pt=product_type,
            pra=pra_date,
        )
        cur.executemany(
            "INSERT INTO DEV_ERP_MILESTONE (PROJECT_CODE, REVISION, MS_CODE, MS_DATE)"
            " VALUES (:c, :r, :m, TO_DATE(:d, 'YYYY-MM-DD'))",
            [{"c": code, "r": r, "m": m, "d": d} for r, m, d in milestones],
        )
    conn.commit()


def create_project(
    api, code: str = "PRJ9", name: str = "Nine", *, source: str = "LOCAL", headers=PM, **fields
) -> dict:
    """All six fields are required; ERP defaults match `add_erp_project`'s row for `code`.
    The PRA Date defaults far ahead so Registrations do not end by it."""
    defaults = {
        "productType": "SOC",
        "plmCode": f"PLM-{code}" if source == "ERP" else f"LPLM-{code}",
        "plmName": "Platform",
        "praDate": "2099-12-31",
    }
    body = {"code": code, "name": name, "source": source, **defaults, **fields}
    r = api.post("/api/v1/projects", json=body, headers=headers)
    assert r.status_code == 201, r.json()
    return r.json()


def set_teams(api, project_id: int, *team_codes: str) -> None:
    """Map Related Teams (ADMIN only; a new Project has none)."""
    r = api.put(
        f"/api/v1/projects/{project_id}/teams", json={"teamCodes": list(team_codes)}, headers=ADMIN
    )
    assert r.status_code == 200, r.json()


def publish_system(api, code: str, scope: str, *sections, group: str = "Core") -> dict:
    """Create a System, save the Draft with `sections`, publish it. Returns the System."""
    s = create_system(api, code, scope, group=group)
    r = put_draft(api, s["id"], *sections)
    assert r.status_code == 200, r.json()
    r = api.post(f"/api/v1/admin/systems/{s['id']}/draft/publish", json={}, headers=ADMIN)
    assert r.status_code == 200, r.json()
    return api.get(f"/api/v1/admin/systems/{s['id']}", headers=ADMIN).json()


def add_revision(api, project_id: int, name: str) -> dict:
    r = api.post(f"/api/v1/projects/{project_id}/revisions", json={"name": name}, headers=PM)
    assert r.status_code == 201, r.json()
    return r.json()


def register(
    api, system_id: int, project_id: int, revision_id: int | None = None, *, headers=PM, **body
) -> dict:
    r = api.post(
        "/api/v1/registrations",
        json={"systemId": system_id, "projectId": project_id, "revisionId": revision_id, **body},
        headers=headers,
    )
    assert r.status_code == 201, r.json()
    return r.json()


def events(conn, reg_id: int) -> list[tuple]:
    """(type, from, to, reason) of a Registration, oldest first."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT EVENT_TYPE, FROM_VALUE, TO_VALUE, REASON FROM R_REG_EVENT_HIST"
            " WHERE REG_ID = :r ORDER BY HIST_ID",
            r=reg_id,
        )
        return cur.fetchall()


def add_product_types(conn, *codes: str) -> None:
    with conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO PRODUCT_TYPE (PRODUCT_TYPE_CODE, NAME) VALUES (:1, :2)",
            [(c, c.title()) for c in codes],
        )
    conn.commit()


def add_user(conn, user_id: str, team_code: str, *, admin: bool = False) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO DEV_HR_USER (USER_ID, USER_NAME, EMAIL, TEAM_CODE, TEAM_NAME)"
            " VALUES (:1, :2, :3, :4, :5)",
            [user_id, f"name-{user_id}", f"{user_id}@example.com", team_code, f"team-{team_code}"],
        )
        if admin:
            cur.execute("INSERT INTO DEV_ADMIN (USER_ID) VALUES (:1)", [user_id])
    conn.commit()
