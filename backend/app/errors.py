"""Uniform error envelope.

Every error body is ``{"error": {"code": ..., "message": ...}}``. ``message`` is
an English string for developers and logs; the UI never renders it and instead
maps ``code`` through its own catalog (frontend ``src/lib/errorCodes.ts`` and
``src/i18n/es.ts``). Any new code must be added there too.
"""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("app.errors")


class ApiError(Exception):
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        *,
        headers: dict[str, str] | None = None,
        details: dict | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.headers = headers
        self.details = details or {}


def _body(code: str, message: str, **extra) -> dict:
    return {"error": {"code": code, "message": message, **extra}}


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error_handler(_request: Request, exc: ApiError):
        return JSONResponse(
            _body(exc.code, exc.message, **exc.details), status_code=exc.status_code, headers=exc.headers
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_request: Request, exc: RequestValidationError):
        fields = [
            {"field": str(err["loc"][-1]) if err["loc"] else "", "code": err["type"]}
            for err in exc.errors()
        ]
        return JSONResponse(
            _body("validation_error", "Request validation failed", fields=fields),
            status_code=422,
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_error_handler(_request: Request, exc: StarletteHTTPException):
        return JSONResponse(
            _body(f"http.{exc.status_code}", str(exc.detail)),
            status_code=exc.status_code,
            headers=getattr(exc, "headers", None),
        )

    @app.exception_handler(Exception)
    async def unhandled_error_handler(_request: Request, exc: Exception):
        logger.error("unhandled exception", exc_info=exc)
        return JSONResponse(
            _body("internal_error", "Internal server error"), status_code=500
        )
