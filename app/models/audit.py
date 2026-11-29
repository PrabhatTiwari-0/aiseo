"""Technical AI-readiness audit models."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class CrawlerRuleStatus(BaseModel):
    """Access status for a specific AI or search crawler in robots.txt."""

    bot_name: str
    owner: str
    status: Literal["allowed", "blocked", "unspecified"]
    matched_rule: str = ""


class RenderDiffResult(BaseModel):
    """Comparison between raw HTTP HTML and headless-rendered DOM text."""

    checked: bool = False
    engine: str = ""
    raw_word_count: int = 0
    rendered_word_count: int = 0
    hidden_word_count: int = 0
    hidden_pct: float = 0.0
    pricing_hidden_in_js: bool = False
    error: str | None = None


class RenderCheck(BaseModel):
    """Raw HTTP fetch and SSR extractability diagnostics."""

    status_code: int | None = None
    final_url: str
    fetch_error: str | None = None
    ssr_extractable: bool = False
    detected_spa_shell: bool = False
    meta_title: str = ""
    meta_description: str = ""
    canonical_url: str = ""
    js_diff: RenderDiffResult = Field(default_factory=RenderDiffResult)


class LlmsTxtCheck(BaseModel):
    """Presence and basic structure of /llms.txt."""

    exists: bool = False
    url: str
    line_count: int = 0
    has_h1: bool = False
    has_links: bool = False
    preview: str = ""


class SchemaCheck(BaseModel):
    """JSON-LD structured data extraction and validation."""

    found_types: list[str] = Field(default_factory=list)
    block_count: int = 0
    missing_recommended: list[str] = Field(default_factory=list)
    parse_errors: int = 0
    raw_blocks: list[dict] = Field(default_factory=list)


class AnswerFirstMetrics(BaseModel):
    """Content structure metrics relevant to LLM/RAG passage extraction."""

    word_count: int = 0
    h1_count: int = 0
    h2_h3_count: int = 0
    question_headings: list[str] = Field(default_factory=list)
    question_heading_ratio: float = 0.0
    table_count: int = 0
    list_count: int = 0
    avg_paragraph_words: float = 0.0
    has_pricing_signals: bool = False


class AuditFinding(BaseModel):
    """Actionable finding from the technical AI-readiness audit."""

    category: Literal["crawlers", "rendering", "schema", "llms_txt", "content"]
    severity: Literal["critical", "warning", "pass"]
    title: str
    detail: str
    recommendation: str


class ExtractedSiteContext(BaseModel):
    """Normalized facts extracted from the target page for downstream generators."""

    title: str = ""
    description: str = ""
    headings: list[str] = Field(default_factory=list)
    key_paragraphs: list[str] = Field(default_factory=list)
    internal_links: list[dict[str, str]] = Field(default_factory=list)
    price_snippets: list[str] = Field(default_factory=list)


class TechnicalAuditResult(BaseModel):
    """Complete deterministic technical AI-readiness audit."""

    readiness_score: int = Field(ge=0, le=100)
    render_check: RenderCheck
    crawler_statuses: list[CrawlerRuleStatus] = Field(default_factory=list)
    llms_txt: LlmsTxtCheck
    schema_check: SchemaCheck
    answer_first: AnswerFirstMetrics
    findings: list[AuditFinding] = Field(default_factory=list)
    extracted_context: ExtractedSiteContext = Field(default_factory=ExtractedSiteContext)
