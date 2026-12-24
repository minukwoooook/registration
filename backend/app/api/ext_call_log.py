"""One EXT_CALL_LOG row per /api/v1/ext/* call (P9zzv, ADR-0050, erd.md 7).

Written after the response is sent, on its own connection (the API's reads are a read-only
transaction). A failed write is logged and never changes the answer. Only error bodies are kept;
no token text, success body or IP is stored. The Host header is kept (REQUEST_HOST, P9zzx).
"""

import logging
import time

from starlette.concurrency import run_in_threadpool
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.logging_config import request_info
from app.repositories import ext_clients
from app.services.ext_auth import clip_bytes

log = logging.getLogger(__name__)

API_PREFIX = "/api/v1"  # the include prefix of every ext router (app.main), not in route.path
EXT_PATH = f"{API_PREFIX}/ext/"
TEXT_MAX = 4000  # bytes: QUERY_STRING, ERROR_BODY
HOST_MAX = 255  # bytes: REQUEST_HOST


class ExtCallLog:
    """Pure ASGI, inside RequestLog (for the request ID) and ExtCors (preflights stop there)."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or not scope["path"].startswith(EXT_PATH):
            await self.app(scope, receive, send)
            return
        start = time.monotonic()
        status = 500
        size = 0
        error = bytearray()

        async def capture(message: Message) -> None:
            nonlocal status, size
            if message["type"] == "http.response.start":
                status = message["status"]
            elif message["type"] == "http.response.body":
                body = message.get("body", b"")
                size += len(body)
                if status >= 400 and len(error) <= TEXT_MAX:
                    error.extend(body)
            await send(message)

        try:
            await self.app(scope, receive, capture)
        finally:
            route = scope.get("route")
            caller = scope.get("state", {}).get("ext_caller")
            info = request_info.get()
            record = {
                "client_id": getattr(caller, "client_id", None),
                "token_id": getattr(caller, "token_id", None),
                "method": scope["method"],
                "path": clip_bytes(scope["path"], 1000),
                "route": API_PREFIX + route.path if route is not None else None,
                "query_string": clip_bytes(
                    scope.get("query_string", b"").decode("latin-1") or None, TEXT_MAX
                ),
                "status_code": status,
                "duration_ms": round((time.monotonic() - start) * 1000),
                "res_size": size,
                "error_body": clip_bytes(error.decode("utf-8", "replace"), TEXT_MAX)
                if status >= 400
                else None,
                "request_id": info.id if info else None,
                "request_host": clip_bytes(_host(scope), HOST_MAX),
            }
            await run_in_threadpool(_write, scope["app"].state.pool, record)


def _host(scope: Scope) -> str | None:
    """The Host the call came in on (P9zzx); sent by the caller, so for the record only."""
    for name, value in scope.get("headers", []):
        if name == b"host":
            return value.decode("latin-1") or None
    return None


def _write(pool, record: dict) -> None:
    try:
        with pool.acquire() as conn:
            ext_clients.insert_call(conn, **record)
            conn.commit()
    except Exception:
        log.exception("ext call record failed")
