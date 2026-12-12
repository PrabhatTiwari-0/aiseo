"""Top-level scan request, report, and summary models."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.models.audit import TechnicalAuditResult
from app.models.fixes import GeneratedFixes
from app.models.visibility import VisibilityResult


class ScanRequest(BaseModel):
    """Input payload for running an OpticGEO audit and multi-engine visibility scan."""

    url: str = Field(..., min_length=3, description="Target website URL or domain")
    brand_name: str = Field(..., min_length=1, max_length=120)
    competitors: list[str] = Field(default_factory=list, max_length=8)
    prompts: list[str] = Field(default_factory=list, max_length=10)
    industry: str = Field(default="", max_length=120)
    engines: list[Literal["gemini", "perplexity", "openai"]] = Field(
        default_factory=lambda: ["gemini"],
        min_length=1,
        max_length=3,
    )
    check_js_diff: bool = Field(
        default=False,
        description="Compare raw HTTP HTML against headless Chrome rendered DOM if Chrome is installed.",
    )
    use_cache: bool = Field(
        default=True,
        description="Reuse recent cached prompt probes within TTL to save API cost.",
    )
    gemini_api_key: str | None = Field(default=None, description="Optional override (never stored).")
    perplexity_api_key: str | None = Field(default=None, description="Optional override (never stored).")
    openai_api_key: str | None = Field(default=None, description="Optional override (never stored).")
    allow_demo_fallback: bool = Field(
        default=True,
        description="Use simulated demo visibility results for engines without configured API keys.",
    )

    @field_validator("url")
    @classmethod
    def normalize_url(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned.startswith(("http://", "https://")):
            cleaned = f"https://{cleaned}"
        return cleaned

    @field_validator("competitors", "prompts")
    @classmethod
    def strip_empty_items(cls, items: list[str]) -> list[str]:
        return [item.strip() for item in items if item and item.strip()]


class ScanReport(BaseModel):
    """Full persisted OpticGEO scan report."""

    id: str
    created_at: str
    url: str
    brand_name: str
    industry: str = ""
    competitors: list[str] = Field(default_factory=list)
    overall_score: int = Field(ge=0, le=100)
    technical_audit: TechnicalAuditResult
    visibility: VisibilityResult
    fixes: GeneratedFixes


class FollowupProbeRequest(BaseModel):
    """Payload to test an additional buyer prompt against an existing scan or sandbox."""

    prompt: str = Field(..., min_length=3, max_length=300)
    engine: Literal["gemini", "perplexity", "openai"] = "gemini"
    gemini_api_key: str | None = None
    allow_demo_fallback: bool = True


class ScanSummary(BaseModel):
    """Lightweight summary row for recent scan history."""

    id: str
    created_at: str
    url: str
    brand_name: str
    overall_score: int
    readiness_score: int
    visibility_score: int | None = None
    mode: str
