"""ADMIN API of S13 API Token 관리 (P9zzv, ADR-0050): the token table, issue, reissue, view,
revoke and the client edit."""

import logging
from datetime import date

import oracledb
from fastapi import APIRouter, Depends, Request, Response

from app import clock
from app.api.errors import ApiError
from app.auth.adapter import CurrentUser, current_user
from app.db import get_conn
from app.models.ext_clients import (
    ExtClientPatch,
    ExtTokenCellOut,
    ExtTokenCreate,
    ExtTokenIn,
    ExtTokenIssued,
    ExtTokenRowOut,
    ExtTokenText,
)
from app.repositories import ext_clients, users
from app.services.ext_auth import (
    TokenKeyMissing,
    TokenUnreadable,
    decrypt_token,
    encrypt_token,
    new_token,
    token_hash,
    token_prefix,
    token_state,
)

log = logging.getLogger(__name__)

router = APIRouter()

NAME_MAX = 200  # UTF-8 bytes
DESCRIPTION_MAX = 1000


def _no_store(response: Response) -> None:
    """A response holding the token text must not be kept by a browser or proxy cache."""
    response.headers["Cache-Control"] = "no-store"


def _bad(field: str, reason: str, message: str = "Check the API Client") -> ApiError:
    return ApiError(400, "VALIDATION_FAILED", message, [{"field": field, "reason": reason}])


def _rule(reason: str, message: str) -> ApiError:
    return ApiError(409, "RULE_VIOLATION", message, [{"field": "token", "reason": reason}])


def _key(request: Request) -> str:
    return request.app.state.settings.ext_token_key


def _row(r: ext_clients.TableRow, today: date) -> ExtTokenRowOut:
    c, t = r.client, r.token
    cell = None
    if t is not None:
        state = token_state(t.revoked_at, t.expires_on, today)
        cell = ExtTokenCellOut(
            token_id=t.token_id,
            prefix=t.prefix,
            state=state,
            expires_on=t.expires_on,
            revoked_at=t.revoked_at,
            revoked_by=t.revoked_by,
            created_by=t.created_by,
            created_at=t.created_at,
            last_called_at=t.last_called_at,
            viewable=t.has_text and state != "REVOKED",
        )
    return ExtTokenRowOut(
        client_id=c.client_id,
        type=c.type,
        name=c.name,
        user_id=c.user_id,
        user_name=r.user_name,
        owner_id=c.owner_id,
        owner_name=r.owner_name,
        description=c.description,
        use=c.use,
        user_missing=c.type == "USER" and not r.user_known,
        last_called_at=r.client_last_called_at,
        token=cell,
    )


def _client_or_404(conn: oracledb.Connection, client_id: int) -> ext_clients.Client:
    c = ext_clients.get_client(conn, client_id)
    if c is None:
        raise ApiError(404, "NOT_FOUND", "API Client not found")
    return c


def _name(value: str) -> str:
    name = value.strip()
    if not name:
        raise _bad("name", "MISSING_ATTR")
    if len(name.encode()) > NAME_MAX:
        raise _bad("name", "TOO_LONG", f"Names can be up to {NAME_MAX} bytes (UTF-8)")
    return name


def _text(value: str | None) -> str | None:
    """Optional text: blank is none."""
    return (value or "").strip() or None


def _description(value: str | None) -> str | None:
    text = _text(value)
    if text is not None and len(text.encode()) > DESCRIPTION_MAX:
        raise _bad("description", "TOO_LONG", f"Up to {DESCRIPTION_MAX} bytes (UTF-8)")
    return text


def _expiry(value: date | None) -> date | None:
    if value is not None and value < clock.today():
        raise _bad("expiresOn", "PAST_DATE", "The expiry date is in the past")
    return value


def _issue(
    conn: oracledb.Connection, key: str, client_id: int, expires_on: date | None, by: str
) -> ExtTokenIssued:
    token = new_token()
    try:
        enc = encrypt_token(token, key)
    except TokenKeyMissing:
        raise _rule("TOKEN_KEY_MISSING", "EXT_TOKEN_KEY is not set on the server") from None
    token_id = ext_clients.insert_token(
        conn, client_id, token_hash(token), enc, token_prefix(token), expires_on, by
    )
    today = clock.today()
    [row] = [r for r in ext_clients.table(conn) if r.token and r.token.token_id == token_id]
    return ExtTokenIssued(row=_row(row, today), token=token)


@router.get("/ext-tokens", response_model=list[ExtTokenRowOut])
def list_tokens(conn: oracledb.Connection = Depends(get_conn, scope="function")):
    today = clock.today()
    return [_row(r, today) for r in ext_clients.table(conn)]


@router.post(
    "/ext-tokens", response_model=ExtTokenIssued, status_code=201, dependencies=[Depends(_no_store)]
)
def create(
    body: ExtTokenCreate,
    request: Request,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    if body.type not in ("SYSTEM", "USER"):
        raise _bad("type", "BAD_VALUE")
    name = _name(body.name)
    description = _description(body.description)
    owner_id = _text(body.owner_id)
    user_id = None
    if body.type == "USER":
        user_id = _text(body.user_id)
        if user_id is None:
            raise _bad("userId", "MISSING_ATTR")
        if user_id not in users.names(conn, [user_id]):
            raise _bad("userId", "UNKNOWN_USER")
        owner_id = user_id
    expires_on = _expiry(body.expires_on)
    client_id = ext_clients.create_client(
        conn,
        type=body.type,
        name=name,
        user_id=user_id,
        owner_id=owner_id,
        description=description,
        by=user.user_id,
    )
    # One transaction: a missing key rolls the new client back too.
    return _issue(conn, _key(request), client_id, expires_on, user.user_id)


@router.patch("/ext-clients/{client_id}", status_code=204)
def patch_client(
    client_id: int,
    body: ExtClientPatch,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    c = _client_or_404(conn, client_id)
    sent = body.model_dump(exclude_unset=True)
    if c.type == "LEGACY":
        for field, json_name in (
            ("name", "name"),
            ("owner_id", "ownerId"),
            ("description", "description"),
        ):
            if field in sent:
                raise _bad(json_name, "LEGACY_READ_ONLY", "Only the use of the shared key changes")
    changes: dict = {}
    if sent.get("name") is not None:
        changes["name"] = _name(sent["name"])
    if "owner_id" in sent and c.type == "SYSTEM":
        changes["owner_id"] = _text(sent["owner_id"])
    if "description" in sent:
        changes["description"] = _description(sent["description"])
    if sent.get("use") is not None:
        changes["use"] = sent["use"]
    if changes:
        ext_clients.update_client(conn, client_id, changes, user.user_id)
    return Response(status_code=204)


@router.post(
    "/ext-clients/{client_id}/tokens",
    response_model=ExtTokenIssued,
    status_code=201,
    dependencies=[Depends(_no_store)],
)
def reissue(
    client_id: int,
    body: ExtTokenIn,
    request: Request,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    c = _client_or_404(conn, client_id)
    if c.type == "LEGACY":
        raise _bad("client", "LEGACY_READ_ONLY", "The shared key has no tokens")
    return _issue(conn, _key(request), client_id, _expiry(body.expires_on), user.user_id)


def _token_or_404(conn: oracledb.Connection, client_id: int, token_id: int):
    found = ext_clients.token_of(conn, client_id, token_id)
    if found is None:
        raise ApiError(404, "NOT_FOUND", "Token not found")
    return found


@router.post(
    "/ext-clients/{client_id}/tokens/{token_id}/reveal",
    response_model=ExtTokenText,
    dependencies=[Depends(_no_store)],
)
def reveal(
    client_id: int,
    token_id: int,
    request: Request,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    enc, revoked_at = _token_or_404(conn, client_id, token_id)
    if revoked_at is not None:
        raise _rule("REVOKED", "A revoked token cannot be viewed")
    try:
        if enc is None:
            raise TokenUnreadable
        token = decrypt_token(enc, _key(request))
    except TokenKeyMissing:
        raise _rule("TOKEN_KEY_MISSING", "EXT_TOKEN_KEY is not set on the server") from None
    except TokenUnreadable:
        raise _rule("TOKEN_UNREADABLE", "The token was encrypted under another key") from None
    ext_clients.insert_view(conn, token_id, user.user_id)
    log.info("ext token %s viewed by %s", token_id, user.user_id)
    return ExtTokenText(token=token)


@router.post("/ext-clients/{client_id}/tokens/{token_id}/revoke", status_code=204)
def revoke(
    client_id: int,
    token_id: int,
    conn: oracledb.Connection = Depends(get_conn, scope="function"),
    user: CurrentUser = Depends(current_user),
):
    _token_or_404(conn, client_id, token_id)
    ext_clients.revoke_token(conn, token_id, user.user_id)
    return Response(status_code=204)
