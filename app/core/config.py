"""Application configuration loaded from environment variables and .env."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for OpticGEO."""

    environment: Literal["dev", "prod"] = "dev"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    perplexity_api_key: str = ""
    perplexity_model: str = "sonar"

    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    database_path: str = "./data/aiseo.db"
    prompt_cache_ttl_hours: int = 24
    http_timeout_seconds: float = 12.0
    js_diff_timeout_seconds: float = 15.0
    max_concurrent_probes: int = 4
    # AI answers vary from one ask to the next, so each live question is asked this many
    # times and reported as "mentioned in N of M answers". Counts as one AI check for quotas.
    visibility_repeats: int = Field(default=3, ge=1, le=5)

    auth_secret: str = "dev-aiseo-secret-change-in-prod"
    enforce_entitlements: bool | None = None
    anon_daily_scan_limit: int = 5
    stripe_secret_key: str = ""
    stripe_prices: dict[str, str] = Field(default_factory=dict)
    stripe_webhook_secret: str = ""

    app_base_url: str = "http://localhost:3000"
    email_from: str = "OpticGEO <no-reply@opticgeo.dev>"
    resend_api_key: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True
    trust_cf_connecting_ip: bool = False

    @model_validator(mode="after")
    def _resolve_environment_defaults(self) -> Settings:
        if self.enforce_entitlements is None:
            self.enforce_entitlements = self.environment != "dev"
        return self

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
