"""API Token rules (P9zzv, ADR-0050): format, hash, state, and the byte clipping of call records."""

import hashlib
from datetime import date, datetime

import pytest
from cryptography.fernet import Fernet

from app.services.ext_auth import (
    TokenKeyMissing,
    TokenUnreadable,
    bearer_token,
    clip_bytes,
    decrypt_token,
    encrypt_token,
    new_token,
    token_hash,
    token_prefix,
    token_state,
)

TODAY = date(2026, 12, 23)


def test_a_new_token_is_long_random_and_marked():
    a, b = new_token(), new_token()
    assert a != b
    assert a.startswith("reg_")
    assert len(a) >= 40


def test_the_hash_is_the_sha256_hex_of_the_utf8_token():
    assert token_hash("reg_abc") == hashlib.sha256(b"reg_abc").hexdigest()
    assert len(token_hash("reg_abc")) == 64


def test_the_prefix_is_the_first_12_characters():
    assert token_prefix("reg_abcdefghijklmn") == "reg_abcdefgh"


@pytest.mark.parametrize(
    ("revoked_at", "expires_on", "state"),
    [
        (None, None, "VALID"),
        (None, TODAY, "VALID"),  # valid through its expiry date
        (None, date(2026, 12, 22), "EXPIRED"),  # the day after
        (datetime(2026, 12, 1), None, "REVOKED"),
        (datetime(2026, 12, 1), date(2026, 1, 1), "REVOKED"),  # revoked wins
    ],
)
def test_token_state(revoked_at, expires_on, state):
    assert token_state(revoked_at, expires_on, TODAY) == state


@pytest.mark.parametrize(
    ("header", "token"),
    [
        ("Bearer reg_x", "reg_x"),
        (None, None),
        ("", None),
        ("Bearer ", None),
        ("Bearer", None),
        ("bearer reg_x", None),  # the scheme is written exactly (api.md)
        ("Basic reg_x", None),
    ],
)
def test_bearer_token(header, token):
    assert bearer_token(header) == token


def test_clip_bytes_keeps_whole_characters_within_the_limit():
    assert clip_bytes("abc", 10) == "abc"
    assert clip_bytes("abcdef", 4) == "abcd"
    # "가" is 3 bytes: 4 bytes hold one, never half of the second.
    assert clip_bytes("가나", 4) == "가"
    assert clip_bytes(None, 4) is None


KEY = Fernet.generate_key().decode()


def test_a_token_encrypts_and_decrypts_with_the_same_key():
    enc = encrypt_token("reg_abc", KEY)

    assert "reg_abc" not in enc
    assert len(enc) <= 400  # TOKEN_ENC VARCHAR2(400), with a full-length token
    assert len(encrypt_token(new_token(), KEY)) <= 400
    assert decrypt_token(enc, KEY) == "reg_abc"


@pytest.mark.parametrize("key", ["", "not-a-fernet-key"])
def test_no_or_a_malformed_key_is_missing(key):
    with pytest.raises(TokenKeyMissing):
        encrypt_token("reg_abc", key)
    with pytest.raises(TokenKeyMissing):
        decrypt_token("x", key)


def test_another_key_cannot_read_it():
    enc = encrypt_token("reg_abc", KEY)

    with pytest.raises(TokenUnreadable):
        decrypt_token(enc, Fernet.generate_key().decode())
