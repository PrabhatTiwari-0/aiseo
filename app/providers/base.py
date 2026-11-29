"""AI visibility provider protocol and shared answer-parsing helpers."""

from __future__ import annotations

import re
from typing import Literal, Protocol
from urllib.parse import urlparse

from pydantic import BaseModel, Field

from app.models import EngineName, PromptProbeResult, ProviderMode, TechnicalAuditResult


class ParsedVisibility(BaseModel):
    """Structured extraction schema for parsing an AI search answer."""

    brand_mentioned: bool
    brand_rank: int | None = Field(
        default=None,
        description="1-based order in which target brand appears among recommended brands, or null if absent.",
    )
    sentiment: Literal["positive", "neutral", "negative", "absent"]
    accuracy_notes: str = Field(
        default="",
        description="Short note comparing stated facts/pricing to verified site context.",
    )
    mentioned_brands: list[str] = Field(default_factory=list)
    competitors_mentioned: list[str] = Field(default_factory=list)


class VisibilityProvider(Protocol):
    """Contract for any AI engine visibility probe (Gemini, Perplexity, OpenAI, Demo)."""

    engine: EngineName
    mode: ProviderMode
    model_used: str

    async def probe_prompts(
        self,
        prompts: list[str],
        brand_name: str,
        competitors: list[str],
        audit: TechnicalAuditResult,
    ) -> list[PromptProbeResult]:
        """Query the AI engine for each prompt and return parsed visibility results."""
        ...


def extract_domain(url: str, title: str = "") -> str:
    """Resolve a human-readable domain from a URL or grounding chunk title."""
    netloc = urlparse(url).netloc.lower().removeprefix("www.")
    if "vertexaisearch.cloud.google.com" in netloc and title:
        cleaned = title.strip().lower().removeprefix("www.")
        if "." in cleaned and " " not in cleaned:
            return cleaned
    return netloc or title.strip() or "unknown"


def heuristic_parse_answer(
    raw_answer: str,
    brand_name: str,
    competitors: list[str],
) -> ParsedVisibility:
    """Fallback deterministic parser if structured JSON parsing is unavailable."""
    lower_text = raw_answer.lower()
    brand_lower = brand_name.lower()
    brand_mentioned = brand_lower in lower_text

    positions: list[tuple[int, str]] = []
    competitors_mentioned: list[str] = []
    for name in [brand_name, *competitors]:
        idx = lower_text.find(name.lower())
        if idx != -1:
            positions.append((idx, name))
            if name.lower() != brand_lower:
                competitors_mentioned.append(name)

    positions.sort(key=lambda item: item[0])
    mentioned_brands = [name for _, name in positions]
    brand_rank = (
        next((i + 1 for i, name in enumerate(mentioned_brands) if name.lower() == brand_lower), None)
        if brand_mentioned
        else None
    )

    sentiment: Literal["positive", "neutral", "negative", "absent"] = "absent"
    if brand_mentioned:
        sentiment = (
            "positive"
            if re.search(r"\b(best|top|recommended|strong|great|popular|leading)\b", lower_text)
            else "neutral"
        )

    return ParsedVisibility(
        brand_mentioned=brand_mentioned,
        brand_rank=brand_rank,
        sentiment=sentiment,
        accuracy_notes="Parsed from engine answer.",
        mentioned_brands=mentioned_brands,
        competitors_mentioned=competitors_mentioned,
    )
