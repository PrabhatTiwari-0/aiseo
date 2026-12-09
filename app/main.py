"""FastAPI application factory and lifecycle configuration."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import router as api_router
from app.core.config import get_settings
from app.repositories import SQLiteScanRepository
from app.services.scheduler import scheduler_loop

STATIC_DIR = Path(__file__).resolve().parent / "static"


@asynccontextmanager
async def lifespan(app_instance: FastAPI) -> AsyncIterator[None]:
    """Initialize shared resources (database repository) on startup."""
    settings = get_settings()
    if settings.environment != "dev" and settings.auth_secret == "dev-aiseo-secret-change-in-prod":
        raise RuntimeError("Refusing to start in non-dev environment with default auth_secret.")
    repo = SQLiteScanRepository(settings.database_path)
    app_instance.state.repository = repo
    task = asyncio.create_task(scheduler_loop(settings, repo, interval_seconds=300))
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application."""
    application = FastAPI(
        title="OpticGEO — GEO Audit & Gemini Visibility Scanner",
        version="0.1.0",
        description="Audit website AI-readiness, probe Gemini Search visibility, and generate GEO fixes.",
        lifespan=lifespan,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    application.include_router(api_router)

    if STATIC_DIR.exists():
        application.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

    @application.get("/", include_in_schema=False)
    async def serve_dashboard() -> FileResponse:
        return FileResponse(STATIC_DIR / "index.html")

    return application


app = create_app()
