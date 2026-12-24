"""API Tokens for /api/v1/ext/* (P9zzv, ADR-0050): the token rules and who is calling.

A token is found by its SHA-256 hex. Its text is also kept encrypted with EXT_TOKEN_KEY (Fernet) so
an ADMIN can view it again; authentication never decrypts. During the move to tokens the shared key
(EXTERNAL_API_TOKEN) still opens the API as the LEGACY client.
"""

import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import date, datetime

import oracledb
from cryptography.fernet import Fernet, InvalidToken

from app.repositories import ext_clients

PREFIX_LEN = 12
_SCHEME = "Bearer "


def new_token() -> str:
    return "reg_" + secrets.token_urlsafe(32)


def token_hash(token: str) -> str:
    # surrogateescape: a header may carry any byte; it then simply matches no stored hash.
    return hashlib.sha256(token.encode("utf-8", "surrogateescape")).hexdigest()


def token_prefix(token: str) -> str:
    return token[:PREFIX_LEN]


def token_state(revoked_at: datetime | None, expires_on: date | None, today: date) -> str:
    """REVOKED wins; a token is valid through its expiry date."""
    if revoked_at is not None:
        return "REVOKED"
    if expires_on is not None and today > expires_on:
        return "EXPIRED"
    return "VALID"


def bearer_token(header: str | None) -> str | None:
    """The token of `Bearer <token>`, written exactly so (api.md); None otherwise."""
    if not header or not header.startswith(_SCHEME):
        return None
    return header[len(_SCHEME) :] or None


def clip_bytes(text: str | None, limit: int) -> str | None:
    """At most `limit` UTF-8 bytes, never cutting a character."""
    if text is None:
        return None
    return text.encode("utf-8", "surrogateescape")[:limit].decode("utf-8", "ignore")


class TokenKeyMissing(Exception):
    """EXT_TOKEN_KEY is empty or not a Fernet key: no token can be issued or viewed."""


class TokenUnreadable(Exception):
    """The token was encrypted under another key."""


def _fernet(key: str) -> Fernet:
    try:
        return Fernet(key)
    except (ValueError, TypeError):
        raise TokenKeyMissing from None


def encrypt_token(token: str, key: str) -> str:
    return _fernet(key).encrypt(token.encode()).decode()


def decrypt_token(enc: str, key: str) -> str:
    f = _fernet(key)
    try:
        return f.decrypt(enc.encode()).decode()
    except InvalidToken:
        raise TokenUnreadable from None


@dataclass(frozen=True)
class Caller:
    """Who called: ok decides 200 or 401; the ids are recorded either way when known."""

    ok: bool
    client_id: int | None = None
    token_id: int | None = None


def authenticate(
    conn: oracledb.Connection, header: str | None, shared_key: str, today: date
) -> Caller:
    token = bearer_token(header)
    if token is None:
        return Caller(False)
    found = ext_clients.token_by_hash(conn, token_hash(token))
    if found is not None:
        valid = token_state(found.revoked_at, found.expires_on, today) == "VALID"
        return Caller(valid and found.client_in_use, found.client_id, found.token_id)
    given = header.encode("utf-8", "surrogateescape")  # type: ignore[union-attr]
    if shared_key and hmac.compare_digest(given, f"{_SCHEME}{shared_key}".encode()):
        legacy = ext_clients.legacy(conn)
        if legacy is None:  # the row was removed: the shared key is no longer taken
            return Caller(False)
        return Caller(legacy[1], legacy[0])
    return Caller(False)
