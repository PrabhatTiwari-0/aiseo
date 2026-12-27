"""AI visibility, share-of-voice, multi-engine, and citation tracking models."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

EngineName = Literal["gemini", "perplexity", "openai", "demo"]
ProviderMode = Literal["gemini_grounded", "perplexity_sonar", "openai_web_search", "multi_engine", "demo"]


class CitedSource(BaseModel):
    """A third-party or primary source cited by an AI engine."""

    title: str = ""
    url: str
    domain: str = ""


class PromptProbeResult(BaseModel):
    """Visibility and citation analysis for a single buyer-intent prompt on an engine."""

    prompt: str
    engine: EngineName = "gemini"
    mode: ProviderMode = "gemini_grounded"
    raw_answer: str
    brand_mentioned: bool = False
    brand_rank: int | None = None
    sentiment: Literal["positive", "neutral", "negative", "absent"] = "absent"
    accuracy_notes: str = ""
    mentioned_brands: list[str] = Field(default_factory=list)
    competitors_mentioned: list[str] = Field(default_factory=list)
    cited_sources: list[CitedSource] = Field(default_factory=list)
    web_search_queries: list[str] = Field(default_factory=list)
    cached: bool = False
    error: str | None = None
    # The same question is asked several times because AI answers vary. This result is the
    # representative answer (the majority outcome); these fields record all the asks.
    runs: int = Field(default=1, ge=1)
    mentioned_runs: int | None = Field(default=None, ge=0)


class EngineSummary(BaseModel):
    """Per-engine visibility breakdown."""

    engine: EngineName
    mode: ProviderMode
    model_used: str
    visibility_score: int | None = Field(default=None, ge=0, le=100)
    mention_rate_pct: float
    avg_rank: float | None = None
    prompt_count: int = 0


class CompetitorShare(BaseModel):
    """Share-of-voice entry across probed prompts."""

    name: str
    is_target_brand: bool = False
    mentions: int
    share_pct: float


class DomainCount(BaseModel):
    """Citation frequency aggregated by domain."""

    domain: str
    count: int


class VisibilityResult(BaseModel):
    """Aggregated AI search visibility across all probed prompts and engines."""

    mode: ProviderMode
    model_used: str
    engines_used: list[EngineName] = Field(default_factory=list)
    engine_breakdown: list[EngineSummary] = Field(default_factory=list)
    visibility_score: int | None = Field(default=None, ge=0, le=100)
    mention_rate_pct: float
    avg_rank: float | None = None
    competitor_shares: list[CompetitorShare] = Field(default_factory=list)
    top_citation_domains: list[DomainCount] = Field(default_factory=list)
    top_citation_urls: list[CitedSource] = Field(default_factory=list)
    prompt_results: list[PromptProbeResult] = Field(default_factory=list)


class GraphNode(BaseModel):
    """Node in the 3D Citation Constellation force-directed graph."""

    id: str
    label: str
    kind: Literal["brand", "competitor", "prompt", "domain"]
    status: Literal["target", "mentioned", "absent", "neutral"] = "neutral"
    weight: float = 1.0
    metadata: dict[str, object] = Field(default_factory=dict)


class GraphLink(BaseModel):
    """Directed relationship connecting prompts, citation domains, and brands."""

    source: str
    target: str
    kind: Literal["cites", "recommends", "supports"]
    weight: float = 1.0


class GraphPayload(BaseModel):
    """Complete 3D citation graph serialized for React Three Fiber + d3-force-3d."""

    scan_id: str
    brand_name: str
    nodes: list[GraphNode] = Field(default_factory=list)
    links: list[GraphLink] = Field(default_factory=list)
