"""EXT_CLIENT, EXT_TOKEN, EXT_CALL_LOG, EXT_TOKEN_VIEW (erd.md 7, P9zzv)."""

from dataclasses import dataclass
from datetime import date, datetime

import oracledb

from app.repositories.rows import is_y, yn


@dataclass(frozen=True)
class TokenRow:
    token_id: int
    client_id: int
    expires_on: date | None
    revoked_at: datetime | None
    client_in_use: bool


@dataclass(frozen=True)
class Client:
    client_id: int
    type: str
    name: str
    user_id: str | None
    owner_id: str | None
    description: str | None
    use: bool


@dataclass(frozen=True)
class TokenCell:
    token_id: int
    prefix: str
    has_text: bool
    expires_on: date | None
    revoked_at: datetime | None
    revoked_by: str | None
    created_by: str | None
    created_at: datetime
    last_called_at: datetime | None


@dataclass(frozen=True)
class TableRow:
    """One S13 table row: a token with its client, or a client with no token (token None)."""

    client: Client
    user_name: str | None
    user_known: bool
    owner_name: str | None
    client_last_called_at: datetime | None
    token: TokenCell | None


def _day(value: datetime | None) -> date | None:
    return value.date() if value is not None else None


def token_by_hash(conn: oracledb.Connection, token_hash: str) -> TokenRow | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT t.TOKEN_ID, t.CLIENT_ID, t.EXPIRES_ON, t.REVOKED_AT, c.USE_YN"
            "  FROM R_EXT_TOKEN t JOIN R_EXT_CLIENT c ON c.CLIENT_ID = t.CLIENT_ID"
            " WHERE t.TOKEN_HASH = :h",
            h=token_hash,
        )
        row = cur.fetchone()
    if row is None:
        return None
    return TokenRow(row[0], row[1], _day(row[2]), row[3], is_y(row[4]))


def legacy(conn: oracledb.Connection) -> tuple[int, bool] | None:
    """The shared key's client (id, in use), or None if its row is gone."""
    with conn.cursor() as cur:
        cur.execute("SELECT CLIENT_ID, USE_YN FROM R_EXT_CLIENT WHERE CLIENT_TYPE = 'LEGACY'")
        row = cur.fetchone()
    return (row[0], is_y(row[1])) if row else None


def insert_call(conn: oracledb.Connection, **record) -> None:
    """REQUESTED_AT is on the DB clock like every other time (SYSTIMESTAMP), set back by the
    call's duration since the row is written after the response."""
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_EXT_CALL_LOG (CLIENT_ID, TOKEN_ID, METHOD, PATH, ROUTE, QUERY_STRING,"
            " STATUS_CODE, DURATION_MS, RES_SIZE, ERROR_BODY, REQUESTED_AT, REQUEST_ID,"
            " REQUEST_HOST)"
            " VALUES (:client_id, :token_id, :method, :path, :route, :query_string,"
            " :status_code, :duration_ms, :res_size, :error_body,"
            " CAST(SYSTIMESTAMP AS TIMESTAMP) - NUMTODSINTERVAL(:duration_ms / 1000, 'SECOND'),"
            " :request_id, :request_host)",
            record,
        )


# Calls that got through: a 401 is recorded against a known token but is not a "call".
_LAST_CALL = (
    "SELECT MAX(l.REQUESTED_AT) FROM R_EXT_CALL_LOG l"
    " WHERE l.{col} = {ref} AND l.STATUS_CODE <> 401"
)

_TABLE = f"""
SELECT c.CLIENT_ID, c.CLIENT_TYPE, c.CLIENT_NAME, c.USER_ID, c.OWNER_ID, c.DESCRIPTION, c.USE_YN,
       hu.USER_NAME, CASE WHEN hu.USER_ID IS NULL THEN 0 ELSE 1 END, ho.USER_NAME,
       CASE WHEN c.CLIENT_TYPE = 'LEGACY'
            THEN ({_LAST_CALL.format(col="CLIENT_ID", ref="c.CLIENT_ID")}) END,
       t.TOKEN_ID, t.TOKEN_PREFIX, CASE WHEN t.TOKEN_ENC IS NULL THEN 0 ELSE 1 END,
       t.EXPIRES_ON, t.REVOKED_AT, t.REVOKED_BY, t.CREATED_BY, t.CREATED_AT,
       CASE WHEN t.TOKEN_ID IS NOT NULL
            THEN ({_LAST_CALL.format(col="TOKEN_ID", ref="t.TOKEN_ID")}) END
  FROM R_EXT_CLIENT c
  LEFT JOIN R_EXT_TOKEN t ON t.CLIENT_ID = c.CLIENT_ID
  LEFT JOIN R_V_HR_USER hu ON hu.USER_ID = c.USER_ID
  LEFT JOIN R_V_HR_USER ho ON ho.USER_ID = c.OWNER_ID
 ORDER BY CASE c.CLIENT_TYPE WHEN 'LEGACY' THEN 0 WHEN 'SYSTEM' THEN 1 ELSE 2 END,
          c.CLIENT_NAME, c.CLIENT_ID, t.TOKEN_ID DESC
"""


def table(conn: oracledb.Connection) -> list[TableRow]:
    with conn.cursor() as cur:
        cur.execute(_TABLE)
        rows = cur.fetchall()
    out = []
    for r in rows:
        token = None
        if r[11] is not None:
            token = TokenCell(
                r[11], r[12], bool(r[13]), _day(r[14]), r[15], r[16], r[17], r[18], r[19]
            )
        out.append(
            TableRow(
                client=Client(r[0], r[1], r[2], r[3], r[4], r[5], is_y(r[6])),
                user_name=r[7],
                user_known=bool(r[8]),
                owner_name=r[9],
                client_last_called_at=r[10],
                token=token,
            )
        )
    return out


def get_client(conn: oracledb.Connection, client_id: int) -> Client | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT CLIENT_ID, CLIENT_TYPE, CLIENT_NAME, USER_ID, OWNER_ID, DESCRIPTION, USE_YN"
            " FROM R_EXT_CLIENT WHERE CLIENT_ID = :id",
            id=client_id,
        )
        r = cur.fetchone()
    return Client(r[0], r[1], r[2], r[3], r[4], r[5], is_y(r[6])) if r else None


def create_client(
    conn: oracledb.Connection,
    *,
    type: str,
    name: str,
    user_id: str | None,
    owner_id: str | None,
    description: str | None,
    by: str,
) -> int:
    with conn.cursor() as cur:
        new_id = cur.var(oracledb.NUMBER)
        cur.execute(
            "INSERT INTO R_EXT_CLIENT (CLIENT_TYPE, CLIENT_NAME, USER_ID, OWNER_ID, DESCRIPTION,"
            " CREATED_BY, UPDATED_BY) VALUES (:t, :n, :u, :o, :d, :usr, :usr)"
            " RETURNING CLIENT_ID INTO :id",
            t=type,
            n=name,
            u=user_id,
            o=owner_id,
            d=description,
            usr=by,
            id=new_id,
        )
        return int(new_id.getvalue()[0])


def update_client(conn: oracledb.Connection, client_id: int, changes: dict, by: str) -> None:
    """changes: field → value, for the fields sent (name, owner_id, description, use)."""
    cols = {"name": "CLIENT_NAME", "owner_id": "OWNER_ID", "description": "DESCRIPTION"}
    sets, binds = [], {"id": client_id, "usr": by}
    for key, value in changes.items():
        if key == "use":
            sets.append("USE_YN = :use_yn")
            binds["use_yn"] = yn(value)
        else:
            sets.append(f"{cols[key]} = :{key}")
            binds[key] = value
    sets += ["UPDATED_BY = :usr", "UPDATED_AT = SYSTIMESTAMP"]
    with conn.cursor() as cur:
        cur.execute(f"UPDATE R_EXT_CLIENT SET {', '.join(sets)} WHERE CLIENT_ID = :id", binds)


def token_of(
    conn: oracledb.Connection, client_id: int, token_id: int
) -> tuple[str | None, datetime | None] | None:
    """(TOKEN_ENC, REVOKED_AT) of a token of this client, or None."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT TOKEN_ENC, REVOKED_AT FROM R_EXT_TOKEN WHERE CLIENT_ID = :c AND TOKEN_ID = :t",
            c=client_id,
            t=token_id,
        )
        r = cur.fetchone()
    return (r[0], r[1]) if r else None


def insert_token(
    conn: oracledb.Connection,
    client_id: int,
    token_hash: str,
    token_enc: str,
    prefix: str,
    expires_on: date | None,
    by: str,
) -> int:
    with conn.cursor() as cur:
        new_id = cur.var(oracledb.NUMBER)
        cur.execute(
            "INSERT INTO R_EXT_TOKEN (CLIENT_ID, TOKEN_HASH, TOKEN_ENC, TOKEN_PREFIX, EXPIRES_ON,"
            " CREATED_BY, UPDATED_BY) VALUES (:c, :h, :enc, :p, :e, :usr, :usr)"
            " RETURNING TOKEN_ID INTO :id",
            c=client_id,
            h=token_hash,
            enc=token_enc,
            p=prefix,
            e=expires_on,
            usr=by,
            id=new_id,
        )
        return int(new_id.getvalue()[0])


def revoke_token(conn: oracledb.Connection, token_id: int, by: str) -> None:
    """Keeps the first revocation: a second one changes nothing."""
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_EXT_TOKEN SET REVOKED_AT = SYSTIMESTAMP, REVOKED_BY = :usr,"
            " UPDATED_BY = :usr, UPDATED_AT = SYSTIMESTAMP"
            " WHERE TOKEN_ID = :t AND REVOKED_AT IS NULL",
            usr=by,
            t=token_id,
        )


def insert_view(conn: oracledb.Connection, token_id: int, by: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO R_EXT_TOKEN_VIEW (TOKEN_ID, VIEWED_BY, CREATED_BY, UPDATED_BY)"
            " VALUES (:t, :usr, :usr, :usr)",
            t=token_id,
            usr=by,
        )
