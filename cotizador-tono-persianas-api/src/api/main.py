"""FastAPI application factory for Toño Persianas Quoter & Inventory API."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.core.config import get_settings
from api.core.database import Base, SessionLocal, engine, install_sqlite_triggers_and_views
from api.core.errors import register_exception_handlers
import api.models  # noqa: F401
from api.routers.auth import router as auth_router
from api.routers.catalog import router as catalog_router
from api.routers.core import router as core_router
from api.routers.imports import router as imports_router
from api.routers.products import router as products_router
from api.routers.quoter import router as quoter_router
from api.routers.suppliers import router as suppliers_router
from api.routers.tools import router as tools_router
from api.routers.vault import router as vault_router
from api.services.security_crypto import ensure_security_config
from api.services.seed_service import ensure_default_settings


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    if settings.database_url.startswith("sqlite"):
        Base.metadata.create_all(bind=engine)
        install_sqlite_triggers_and_views(engine)
    with SessionLocal() as db:
        ensure_default_settings(db)
        ensure_security_config(db)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Toño Persianas — Cotizador e Inventario API",
        version="0.1.0",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Folio-Display", "X-Pdf-Id", "Content-Disposition"],
    )
    register_exception_handlers(app)
    app.include_router(core_router)
    app.include_router(auth_router)
    app.include_router(vault_router)
    app.include_router(catalog_router)
    app.include_router(suppliers_router)
    app.include_router(tools_router)
    app.include_router(products_router)
    app.include_router(imports_router)
    app.include_router(quoter_router)
    return app


app = create_app()
