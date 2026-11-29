"""Application configuration loaded from environment variables and .env."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for AISEO."""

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

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
