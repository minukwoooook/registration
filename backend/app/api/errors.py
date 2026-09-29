"""Common error response: {"code", "message", "fields"} (docs/api.md → 오류 응답)."""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

_STATUS_CODES = {
    400: "VALIDATION_FAILED",
    401: "UNAUTHENTICATED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    405: "NOT_FOUND",
    409: "RULE_VIOLATION",
}


class ApiError(Exception):
    def __init__(
        self, status: int, code: str, message: str, fields: list[dict[str, Any]] | None = None
    ):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.fields = fields or []


def _body(code: str, message: str, fields: list[dict[str, Any]] | None = None) -> dict:
    return {"code": code, "message": message, "fields": fields or []}


def _field_path(loc: tuple) -> str:
    # loc is ("body", "changes", 0, "values"); aliases are already camelCase.
    parts = loc[1:] if loc and loc[0] in ("body", "query", "path", "header") else loc
    return ".".join(str(p) for p in parts)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    def _api_error(_: Request, e: ApiError):
        return JSONResponse(_body(e.code, e.message, e.fields), status_code=e.status)

    @app.exception_handler(RequestValidationError)
    def _validation(_: Request, e: RequestValidationError):
        fields = [{"field": _field_path(err["loc"]), "reason": err["type"]} for err in e.errors()]
        return JSONResponse(
            _body("VALIDATION_FAILED", "요청 형식을 확인하세요", fields), status_code=400
        )

    @app.exception_handler(StarletteHTTPException)
    def _http(_: Request, e: StarletteHTTPException):
        code = _STATUS_CODES.get(e.status_code, "ERROR")
        return JSONResponse(_body(code, str(e.detail)), status_code=e.status_code)
