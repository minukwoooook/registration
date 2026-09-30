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
