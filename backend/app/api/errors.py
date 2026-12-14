"""Common error response: {"code", "message", "fields"} (docs/api.md → 오류 응답)."""

import json
import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger(__name__)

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


def _respond(status: int, code: str, message: str, fields: list[dict[str, Any]] | None = None):
    level = logging.WARNING if status >= 500 else logging.INFO
    shown = f" {json.dumps(fields, ensure_ascii=False)}" if fields else ""
    log.log(level, "%d %s %s%s", status, code, message, shown)
    return JSONResponse(_body(code, message, fields), status_code=status)


def _field_path(loc: tuple) -> str:
    # loc is ("body", "changes", 0, "values"); aliases are already camelCase.
    parts = loc[1:] if loc and loc[0] in ("body", "query", "path", "header") else loc
    return ".".join(str(p) for p in parts)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    def _api_error(_: Request, e: ApiError):
        return _respond(e.status, e.code, e.message, e.fields)

    @app.exception_handler(RequestValidationError)
    def _validation(_: Request, e: RequestValidationError):
        fields = [{"field": _field_path(err["loc"]), "reason": err["type"]} for err in e.errors()]
        return _respond(400, "VALIDATION_FAILED", "Invalid request", fields)

    @app.exception_handler(StarletteHTTPException)
    def _http(_: Request, e: StarletteHTTPException):
        code = _STATUS_CODES.get(e.status_code, "ERROR")
        return _respond(e.status_code, code, str(e.detail))
