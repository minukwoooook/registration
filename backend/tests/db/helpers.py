"""Helpers shared by API-level DB tests."""

from app.config import Settings
from tests.db.conftest import TEST_DB

PM = {"X-User-Id": "pm01"}
ADMIN = {"X-User-Id": "adm01"}


def make_settings() -> Settings:
    return Settings(
        db_dsn=TEST_DB["dsn"],
        db_user=TEST_DB["user"],
        db_password=TEST_DB["password"],
        internal_api_token="test-token",
    )


def create_query(api, purpose: str, sql: str) -> int:
    r = api.post("/api/v1/admin/queries", json={"purpose": purpose, "sqlText": sql}, headers=ADMIN)
    assert r.status_code == 201, r.json()
    return r.json()["id"]


def create_subcat(api, code: str, *, need_revision: bool, listed: bool = True) -> None:
    body = {"typeCode": code, "typeName": code, "needRevision": need_revision}
    if listed:
        body["listQueryId"] = create_query(api, "SUBCAT_LIST", "SELECT 'CPU' VALUE FROM DUAL")
    r = api.post("/api/v1/admin/subcat-types", json=body, headers=ADMIN)
    assert r.status_code == 201, r.json()


def create_system(api, code: str = "SYS1", scope: str = "PR") -> dict:
    r = api.post(
        "/api/v1/admin/systems",
        json={"systemCode": code, "systemName": f"{code} name", "scope": scope},
        headers=ADMIN,
    )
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
    name: str,
    *,
    product_type: str = "SOC",
    plm_code: str = "PLM-1",
    plm_name: str = "Platform",
    boi_code: str = "B-1",
    milestones: list[tuple[str, str, str]] = (),
) -> None:
    """A stub ERP Project with (revision, ms_code, 'YYYY-MM-DD') milestones."""
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO DEV_ERP_PROJECT (PROJECT_CODE, PROJECT_NAME, PLM_CODE, PLM_NAME,"
            " PRODUCT_TYPE, BOI_CODE) VALUES (:c, :n, :pc, :pn, :pt, :b)",
            c=code,
            n=name,
            pc=plm_code,
            pn=plm_name,
            pt=product_type,
            b=boi_code,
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
    body = {"code": code, "name": name, "source": source, **fields}
    r = api.post("/api/v1/projects", json=body, headers=headers)
    assert r.status_code == 201, r.json()
    return r.json()


def add_user(conn, user_id: str, team_code: str, *, admin_team: bool = False) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO DEV_HR_USER (USER_ID, USER_NAME, EMAIL, TEAM_CODE, TEAM_NAME)"
            " VALUES (:1, :2, :3, :4, :5)",
            [user_id, f"name-{user_id}", f"{user_id}@example.com", team_code, f"team-{team_code}"],
        )
        if admin_team:
            cur.execute(
                "MERGE INTO CODE c USING (SELECT :1 AS CODE FROM DUAL) s"
                " ON (c.CODE_GROUP = 'ADMIN_TEAM' AND c.CODE = s.CODE)"
                " WHEN NOT MATCHED THEN INSERT (CODE_GROUP, CODE, CODE_NAME)"
                " VALUES ('ADMIN_TEAM', s.CODE, s.CODE)",
                [team_code],
            )
    conn.commit()
