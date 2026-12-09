"""FastAPI dependency providers."""

from __future__ import annotations

from fastapi import Header, HTTPException, Request

from app.core.auth import decode_access_token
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


def get_optional_user(
    request: Request,
    authorization: str | None = Header(default=None),
) -> dict[str, str] | None:
    """Return authenticated user dict from Bearer token, or None if anonymous."""
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    claims = decode_access_token(token, get_app_settings().auth_secret)
    if not claims or "sub" not in claims:
        return None
    repo = get_scan_repository(request)
    if hasattr(repo, "get_user_by_id"):
        user = repo.get_user_by_id(str(claims["sub"]))  # type: ignore[no-any-return]
        if not user:
            return None
        current_tv = int(user.get("token_version", 1) or 1)
        token_tv = int(claims.get("tv", 1) or 1)
        if token_tv != current_tv:
            return None
        return user
    return None


def require_current_user(
    request: Request,
    authorization: str | None = Header(default=None),
) -> dict[str, str]:
    """Require a valid Bearer token and return the current user row."""
    user = get_optional_user(request, authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user
