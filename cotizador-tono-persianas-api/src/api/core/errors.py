"""Standardized 100% Spanish API error envelope and exception handlers."""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError


class AppError(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 400,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": {"code": exc.code, "message": exc.message, "details": exc.details}},
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "VALIDATION_ERROR",
                    "message": "Los datos enviados contienen errores de validación.",
                    "details": {"errors": exc.errors()},
                }
            },
        )

    @app.exception_handler(IntegrityError)
    async def handle_integrity_error(_request: Request, exc: IntegrityError) -> JSONResponse:
        detail = str(exc.orig) if exc.orig else str(exc)
        if "VENDIDA" in detail:
            return JSONResponse(
                status_code=409,
                content={
                    "error": {
                        "code": "QUOTE_READ_ONLY",
                        "message": "La cotización está en estado VENDIDA y es de solo lectura.",
                        "details": {},
                    }
                },
            )
        return JSONResponse(
            status_code=409,
            content={
                "error": {
                    "code": "DATABASE_CONFLICT",
                    "message": "Conflicto de integridad en la base de datos.",
                    "details": {"detail": detail},
                }
            },
        )
