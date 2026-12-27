"""Technical AI-readiness audit models."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator


class CrawlerRuleStatus(BaseModel):
    """Access status for a specific AI or search crawler in robots.txt."""

    bot_name: str
    owner: str
    status: Literal["allowed", "blocked", "unspecified"]
    matched_rule: str = ""
    purpose: Literal["search", "training"] = "search"
    blocked_paths: list[str] = Field(default_factory=list)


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


class PageCheck(BaseModel):
    area: Literal["Search", "Accessibility", "Mobile", "Sharing"]
    label: str
    state: Literal["found", "review", "na"]
    detail: str
    fix: str = ""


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
    page_checks: list[PageCheck] = Field(default_factory=list)
    js_diff: RenderDiffResult = Field(default_factory=RenderDiffResult)


class LlmsTxtCheck(BaseModel):
    """Presence and basic structure of /llms.txt."""

    exists: bool = False
    url: str
    line_count: int = 0
    has_h1: bool = False
    has_links: bool = False
    preview: str = ""


class SitemapCheck(BaseModel):
    """Whether AI and search crawlers can find a list of the site's pages (sitemap.xml)."""

    checked: bool = False  # False on reports made before this check existed
    exists: bool = False
    url: str = ""
    source: Literal["robots.txt", "default location", ""] = ""
    listed_in_robots: bool = False
    is_index: bool = False  # a sitemap index that points to other sitemaps
    url_count: int = 0
    count_is_partial: bool = False  # only the first part of a very large file was read
    has_lastmod: bool = False
    error: str | None = None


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
    quotable_fact_count: int = 0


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
    social_profiles: list[str] = Field(
        default_factory=list, description="Official profile URLs linked from the page (for sameAs)."
    )
    qa_pairs: list[dict[str, str]] = Field(
        default_factory=list,
        description="Question headings already on the page with the text that answers them.",
    )


class ScoreComponent(BaseModel):
    """Points earned in one readiness area; the components sum to `readiness_score`."""

    category: Literal["crawlers", "rendering", "schema", "llms_txt", "content"]
    label: str
    earned: int = Field(ge=0)
    max_points: int = Field(gt=0)
    summary: str


class TechnicalAuditResult(BaseModel):
    """Complete deterministic technical AI-readiness audit."""

    readiness_score: int = Field(ge=0, le=100)
    render_check: RenderCheck
    crawler_statuses: list[CrawlerRuleStatus] = Field(default_factory=list)
    llms_txt: LlmsTxtCheck
    sitemap: SitemapCheck = Field(default_factory=SitemapCheck)
    schema_check: SchemaCheck
    answer_first: AnswerFirstMetrics
    findings: list[AuditFinding] = Field(default_factory=list)
    extracted_context: ExtractedSiteContext = Field(default_factory=ExtractedSiteContext)
    score_breakdown: list[ScoreComponent] = Field(default_factory=list)

    @model_validator(mode="after")
    def _fill_score_breakdown(self) -> TechnicalAuditResult:
        # Reports saved before the breakdown existed (and hand-built fixtures) get it derived
        # from their stored metrics. Imported lazily: the scoring rules live in the auditor
        # service, which itself imports these models.
        if not self.score_breakdown:
            from app.services.auditor import readiness_components

            self.score_breakdown = readiness_components(
                render_check=self.render_check,
                crawler_statuses=self.crawler_statuses,
                llms_txt=self.llms_txt,
                schema_check=self.schema_check,
                answer_first=self.answer_first,
            )
        return self


class QuickAuditRequest(BaseModel):
    """Public quick-audit input payload."""

    url: str = Field(..., min_length=3, max_length=512)


class QuickAuditBot(BaseModel):
    """Per-bot crawl permission summary for the hero X-ray."""

    name: str
    allowed: bool
    purpose: Literal["search", "training"] = "search"


class QuickAuditIssue(BaseModel):
    """Compact issue pill for the hero X-ray result."""

    code: str = ""
    label: str
    severity: Literal["bad", "warn"]
    points_lost: int = Field(ge=0)


class QuickAuditResponse(BaseModel):
    """Lightweight deterministic audit response for the landing X-ray."""

    url: str
    final_url: str
    readiness_score: int = Field(ge=0, le=100)
    score_breakdown: list[ScoreComponent] = Field(default_factory=list)
    bots: list[QuickAuditBot] = Field(default_factory=list)
    has_llms_txt: bool
    jsonld_types: list[str] = Field(default_factory=list)
    price_visible_in_html: bool
    title: str = ""
    h1: str = ""
    page_checks: list[PageCheck] = Field(default_factory=list)
    top_issues: list[QuickAuditIssue] = Field(default_factory=list)
