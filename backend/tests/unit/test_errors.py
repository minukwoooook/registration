from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.errors import ApiError, install_error_handlers
from app.models.base import CamelModel


class _Body(CamelModel):
    project_name: str
    sort_order: int


def _client() -> TestClient:
    app = FastAPI()
    install_error_handlers(app)

    @app.get("/missing")
    def missing():
        raise ApiError(404, "NOT_FOUND", "대상이 없습니다")

    @app.post("/body")
    def body(b: _Body):
        return b

    return TestClient(app)


def test_api_error_uses_the_common_shape():
    r = _client().get("/missing")
    assert r.status_code == 404
    assert r.json() == {"code": "NOT_FOUND", "message": "대상이 없습니다", "fields": []}


def test_malformed_body_is_400_with_camel_case_field_paths():
    r = _client().post("/body", json={"sortOrder": "x"})
    assert r.status_code == 400
    body = r.json()
    assert body["code"] == "VALIDATION_FAILED"
    fields = {f["field"]: f["reason"] for f in body["fields"]}
    assert fields == {"projectName": "missing", "sortOrder": "int_parsing"}


def test_unknown_route_is_404_in_the_common_shape():
    r = _client().get("/nope")
    assert r.status_code == 404
    assert r.json()["code"] == "NOT_FOUND"


def test_camel_model_serializes_camel_case():
    assert _Body(projectName="A", sortOrder=1).model_dump(by_alias=True) == {
        "projectName": "A",
        "sortOrder": 1,
    }
