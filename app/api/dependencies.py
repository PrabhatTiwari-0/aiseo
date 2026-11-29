"""FastAPI dependency providers."""

from __future__ import annotations

from fastapi import Request

from app.core.config import Settings, get_settings
from app.repositories import ScanRepository, SQLiteScanRepository
from app.services.scan_service import ScanService


def get_app_settings() -> Settings:
    """Provide cached runtime settings."""
    return get_settings()


def get_scan_repository(request: Request) -> ScanRepository:
    """Provide the repository initialized during app lifespan (or lazy-create for tests)."""
    repo: ScanRepository | None = getattr(request.app.state, "repository", None)
    if repo is None:
        repo = SQLiteScanRepository(get_settings().database_path)
        request.app.state.repository = repo
    return repo


def get_scan_service(request: Request) -> ScanService:
    """Provide a ScanService wired with settings and the active repository."""
    return ScanService(settings=get_app_settings(), repository=get_scan_repository(request))
