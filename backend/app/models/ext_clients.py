"""ADMIN API of S13 API Token 관리 (P9zzv, ADR-0050)."""

from datetime import date, datetime

from app.models.base import CamelModel


class ExtTokenCreate(CamelModel):
    """[Token 발급]: a new API Client and its first token."""

    type: str  # SYSTEM | USER (checked in the API to answer with a field reason)
    name: str
    user_id: str | None = None
    owner_id: str | None = None
    description: str | None = None
    expires_on: date | None = None


class ExtTokenIn(CamelModel):
    """[재발급]."""

    expires_on: date | None = None


class ExtClientPatch(CamelModel):
    name: str | None = None
    owner_id: str | None = None
    description: str | None = None
    use: bool | None = None


class ExtTokenCellOut(CamelModel):
    token_id: int
    prefix: str
    state: str  # VALID | EXPIRED | REVOKED
    expires_on: date | None
    revoked_at: datetime | None
    revoked_by: str | None
    created_by: str | None
    created_at: datetime
    last_called_at: datetime | None
    viewable: bool


class ExtTokenRowOut(CamelModel):
    """One S13 row: a token with its client; token None for a client with none (LEGACY)."""

    client_id: int
    type: str
    name: str
    user_id: str | None
    user_name: str | None
    owner_id: str | None
    owner_name: str | None
    description: str | None
    use: bool
    user_missing: bool
    last_called_at: datetime | None  # LEGACY only: the client's last call
    token: ExtTokenCellOut | None


class ExtTokenIssued(CamelModel):
    row: ExtTokenRowOut
    token: str  # the token text


class ExtTokenText(CamelModel):
    token: str
