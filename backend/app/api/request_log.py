"""One log line per request and a request ID on every line it logs (architecture.md → 로그)."""

import logging
import time
import uuid

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.logging_config import RequestInfo, request_info

log = logging.getLogger("app.request")

_QUIET = {"/healthz"}  # probes


class RequestLog:
    """Pure ASGI (not BaseHTTPMiddleware) so the ContextVar reaches the endpoint's thread."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["path"] in _QUIET:
            await self.app(scope, receive, send)
            return
        info = RequestInfo(uuid.uuid4().hex[:12])
        token = request_info.set(info)
        status = 500
        start = time.monotonic()

        async def send_with_id(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                headers = list(message.get("headers", []))
                message["headers"] = [*headers, (b"x-request-id", info.id.encode())]
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        except Exception:
            log.exception("unhandled error")
            raise
        finally:
            ms = (time.monotonic() - start) * 1000
            # Path only: the query string may carry search text.
            log.info(
                "%s %s %d %.0fms user=%s",
                scope["method"],
                scope["path"],
                status,
                ms,
                info.user or "-",
            )
            request_info.reset(token)
