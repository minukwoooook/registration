"""require_token on /internal/jobs/*: a wrong token of any bytes is 401, never 500."""

from types import SimpleNamespace

import pytest

from app.api.errors import ApiError
from app.api.jobs import require_token


def _request(token: str):
    settings = SimpleNamespace(internal_api_token=token)
    return SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(settings=settings)))


def test_the_right_token_passes():
    require_token(_request("secret"), authorization="Bearer secret")


# Starlette decodes header bytes as latin-1, so b"\xff\xfe" arrives as "\xff\xfe".
@pytest.mark.parametrize("header", ["Bearer \xff\xfe", "Bearer 토큰", None, "Bearer wrong"])
def test_a_wrong_token_is_401(header):
    with pytest.raises(ApiError) as e:
        require_token(_request("secret"), authorization=header)
    assert (e.value.status, e.value.code) == (401, "UNAUTHENTICATED")


# An unset token must close the jobs, as with the external API key: "Bearer " alone would match.
@pytest.mark.parametrize("header", ["Bearer ", "Bearer", None])
def test_without_a_configured_token_every_call_is_refused(header):
    with pytest.raises(ApiError) as e:
        require_token(_request(""), authorization=header)
    assert (e.value.status, e.value.code) == (401, "UNAUTHENTICATED")
