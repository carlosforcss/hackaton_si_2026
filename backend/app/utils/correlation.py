"""Per-request / per-tool-call correlation id carried in a context variable, so a
safe error code returned to a client can be matched to the server-side traceback."""

import re
import uuid
from contextvars import ContextVar

correlation_id: ContextVar[str] = ContextVar("correlation_id", default="-")

_VALID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


def new_correlation_id() -> str:
    return uuid.uuid4().hex[:16]


def accept_correlation_id(candidate: str | None) -> str:
    """Reuse a well-formed caller-supplied id (e.g. from a proxy); never trust a
    malformed one into logs or headers."""
    return candidate if candidate and _VALID.match(candidate) else new_correlation_id()


class CorrelationIdMiddleware:
    """Raw ASGI middleware: sets the id for the whole request and echoes it back
    as `X-Request-ID`."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return
        incoming = next(
            (v.decode("latin-1") for k, v in scope["headers"] if k == b"x-request-id"),
            None,
        )
        identifier = accept_correlation_id(incoming)
        token = correlation_id.set(identifier)

        async def send_with_id(message):
            if message["type"] == "http.response.start":
                headers = [h for h in message.get("headers", []) if h[0] != b"x-request-id"]
                headers.append((b"x-request-id", identifier.encode("latin-1")))
                message = {**message, "headers": headers}
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        finally:
            correlation_id.reset(token)
