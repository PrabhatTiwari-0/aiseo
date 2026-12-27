"""FastAPI application factory and lifecycle configuration."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.core.config import Settings, get_settings
from app.repositories import SQLiteScanRepository
from app.services.scheduler import scheduler_loop


logger = logging.getLogger(__name__)

# Secrets that have appeared in code or docs; anyone could forge tokens with them.
_KNOWN_PLACEHOLDER_SECRETS = {
    "dev-aiseo-secret-change-in-prod",
    "change-me-to-a-long-random-secret",
    "paste-your-generated-secret-here",
}
_MIN_AUTH_SECRET_LENGTH = 32


def check_production_settings(settings: Settings) -> None:
    """Refuse to run outside dev with an unsafe auth secret; warn if plan limits are off."""
    if settings.environment == "dev":
        return
    secret = settings.auth_secret.strip()
    if secret in _KNOWN_PLACEHOLDER_SECRETS or len(secret) < _MIN_AUTH_SECRET_LENGTH:
        raise RuntimeError(
            "Refusing to start outside dev: AUTH_SECRET must be a unique random value of at least "
            f"{_MIN_AUTH_SECRET_LENGTH} characters (not a placeholder). Generate one with: "
            'python -c "import secrets; print(secrets.token_urlsafe(48))"'
        )
    if not settings.enforce_entitlements:
        logger.warning(
            "ENFORCE_ENTITLEMENTS is off in %s: every plan limit and paid feature is unlocked for all users.",
            settings.environment,
        )


@asynccontextmanager
async def lifespan(app_instance: FastAPI) -> AsyncIterator[None]:
    """Initialize shared resources (database repository) on startup."""
    settings = get_settings()
    check_production_settings(settings)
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
    from app.api.diagnostics import router as diagnostics_router
    application.include_router(diagnostics_router)
    application.include_router(api_router)
    return application


app = create_app()
