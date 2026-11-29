"""Tests for Perplexity/OpenAI providers, JS-vs-HTML diff, SQLite cache/outreach/trends, and PDF export."""

from pathlib import Path

import httpx
import pytest

from app.models import (
    CrawlerRuleStatus,
    LlmsTxtCheck,
    OutreachUpdateRequest,
    PromptProbeResult,
    TechnicalAuditResult,
)
from app.providers import OpenAISearchProvider, PerplexityProvider
from app.repositories import SQLiteScanRepository
from app.services.auditor import analyze_html_document
from app.services.graph import build_kova_sandbox_report
from app.services.js_diff import compute_dom_diff_metrics
from app.services.pdf_exporter import render_pdf_report


def _sample_audit() -> TechnicalAuditResult:
    html = "<html><head><title>Kova</title></head><body><h1>Kova</h1><p>CRM tool</p></body></html>"
    render, schema, af, ctx = analyze_html_document(html, "https://kovacrm.com/")
    return TechnicalAuditResult(
        readiness_score=50,
        render_check=render,
        crawler_statuses=[
            CrawlerRuleStatus(bot_name="OAI-SearchBot", owner="OpenAI", status="allowed", matched_rule="Allow: /")
        ],
        llms_txt=LlmsTxtCheck(exists=False, url="https://kovacrm.com/llms.txt"),
        schema_check=schema,
        answer_first=af,
        findings=[],
        extracted_context=ctx,
    )


@pytest.mark.asyncio
async def test_perplexity_provider_extracts_citations_and_rank() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "content": "Leading options are Pipedrive first, and Kova CRM is a top lightweight pick."
                        }
                    }
                ],
                "citations": ["https://www.g2.com/categories/crm", "https://www.reddit.com/r/SaaS/"],
            },
        )

    provider = PerplexityProvider(api_key="test-key", transport=httpx.MockTransport(handler))
    results = await provider.probe_prompts(
        prompts=["Best CRM for startups"],
        brand_name="Kova CRM",
        competitors=["Pipedrive", "HubSpot"],
        audit=_sample_audit(),
    )
    assert len(results) == 1
    res = results[0]
    assert res.engine == "perplexity"
    assert res.brand_mentioned is True
    assert res.brand_rank == 2
    assert [s.domain for s in res.cited_sources] == ["g2.com", "reddit.com"]


@pytest.mark.asyncio
async def test_openai_search_provider_extracts_url_citations() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "output": [
                    {
                        "content": [
                            {
                                "text": "Kova CRM is recommended for 10-person teams ahead of Pipedrive.",
                                "annotations": [
                                    {
                                        "type": "url_citation",
                                        "title": "Forbes CRM Guide",
                                        "url": "https://www.forbes.com/crm-guide",
                                    }
                                ],
                            }
                        ]
                    }
                ]
            },
        )

    provider = OpenAISearchProvider(api_key="test-key", transport=httpx.MockTransport(handler))
    results = await provider.probe_prompts(
        prompts=["Best CRM under $50"],
        brand_name="Kova CRM",
        competitors=["Pipedrive"],
        audit=_sample_audit(),
    )
    assert len(results) == 1
    res = results[0]
    assert res.engine == "openai"
    assert res.brand_mentioned is True
    assert res.brand_rank == 1
    assert res.cited_sources[0].domain == "forbes.com"


def test_compute_dom_diff_detects_hidden_js_pricing() -> None:
    rendered_html = """
    <html><body>
      <h1>Kova CRM</h1>
      <p>Pricing starts at $29/month per user with unlimited contacts and 15-minute setup for remote sales teams.</p>
    </body></html>
    """
    diff = compute_dom_diff_metrics(
        rendered_html=rendered_html,
        raw_word_count=4,
        raw_has_pricing=False,
    )
    assert diff.checked is True
    assert diff.rendered_word_count >= 16
    assert diff.hidden_word_count > 10
    assert diff.hidden_pct > 70.0
    assert diff.pricing_hidden_in_js is True


def test_sqlite_cache_trends_and_outreach(tmp_path: Path) -> None:
    repo = SQLiteScanRepository(str(tmp_path / "aiseo.db"))

    # Cache hit & demo exclusion
    live_probe = PromptProbeResult(
        prompt="Best CRM for startups",
        engine="gemini",
        mode="gemini_grounded",
        raw_answer="Kova CRM is great.",
        brand_mentioned=True,
        brand_rank=1,
        sentiment="positive",
    )
    repo.set_cached_probe("gemini", "gemini-2.5-flash", "Best CRM for startups", live_probe)
    hit = repo.get_cached_probe("gemini", "gemini-2.5-flash", "  best   crm for startups ", ttl_hours=24)
    assert hit is not None
    assert hit.cached is True
    assert hit.raw_answer == "Kova CRM is great."

    # Saving report seeds outreach & trends
    report = build_kova_sandbox_report()
    repo.save(report)
    trends = repo.list_brand_trends("Kova CRM")
    assert len(trends) == 1
    assert trends[0].overall_score == report.overall_score

    outreach = repo.list_outreach("Kova CRM")
    assert len(outreach) >= 3
    updated = repo.update_outreach(outreach[0].id, OutreachUpdateRequest(status="pitched", notes="Emailed editor"))
    assert updated is not None
    assert updated.status == "pitched"
    assert updated.notes == "Emailed editor"


def test_render_pdf_report_outputs_valid_pdf_with_unicode_text() -> None:
    report = build_kova_sandbox_report()
    pdf_bytes = render_pdf_report(report)
    assert pdf_bytes.startswith(b"%PDF-")
    assert len(pdf_bytes) > 1500
