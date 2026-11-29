"""Tests for GEO fix generators, visibility aggregation, and provider parsing."""

import json

import pytest
from google.genai import types

from app.models import AuditFinding, CrawlerRuleStatus, LlmsTxtCheck, TechnicalAuditResult
from app.providers import (
    DemoVisibilityProvider,
    extract_citations,
    heuristic_parse_answer,
)
from app.services.auditor import analyze_html_document
from app.services.generators import build_generated_fixes, generate_llms_txt
from app.services.visibility import aggregate_visibility


def _sample_audit() -> TechnicalAuditResult:
    html = """
    <html>
      <head>
        <title>Kova CRM | Simple Sales CRM</title>
        <meta name="description" content="Kova CRM is a fast CRM for small remote teams at $29/mo." />
      </head>
      <body>
        <h1>Kova CRM</h1>
        <p>Manage deals and contacts with $29/month transparent pricing and zero bloat.</p>
        <a href="/pricing">Pricing</a>
        <a href="/docs">Docs</a>
      </body>
    </html>
    """
    render, schema, af, ctx = analyze_html_document(html, "https://kovacrm.com/")
    return TechnicalAuditResult(
        readiness_score=55,
        render_check=render,
        crawler_statuses=[
            CrawlerRuleStatus(
                bot_name="OAI-SearchBot",
                owner="OpenAI Search",
                status="allowed",
                matched_rule="User-agent: * (root '/' not restricted)",
            )
        ],
        llms_txt=LlmsTxtCheck(exists=False, url="https://kovacrm.com/llms.txt"),
        schema_check=schema,
        answer_first=af,
        findings=[
            AuditFinding(
                category="llms_txt",
                severity="warning",
                title="Missing /llms.txt",
                detail="Not found",
                recommendation="Add /llms.txt",
            )
        ],
        extracted_context=ctx,
    )


def test_generate_llms_txt_structure() -> None:
    audit = _sample_audit()
    content = generate_llms_txt("Kova CRM", "https://kovacrm.com/", "B2B CRM", audit)
    assert content.startswith("# Kova CRM")
    assert "## Key Facts" in content
    assert "[Pricing](https://kovacrm.com/pricing)" in content


@pytest.mark.asyncio
async def test_demo_provider_and_fixes_produce_valid_json_ld() -> None:
    audit = _sample_audit()
    provider = DemoVisibilityProvider()
    probes = await provider.probe_prompts(
        prompts=["Best CRM under $50/month", "What does Kova CRM cost?"],
        brand_name="Kova CRM",
        competitors=["Pipedrive", "HubSpot"],
        audit=audit,
    )
    vis = aggregate_visibility(probes, "Kova CRM", ["Pipedrive", "HubSpot"], provider)

    assert vis.mode == "demo"
    assert len(vis.prompt_results) == 2

    fixes = await build_generated_fixes(
        brand_name="Kova CRM",
        url="https://kovacrm.com/",
        industry="B2B CRM",
        competitors=["Pipedrive", "HubSpot"],
        audit=audit,
        visibility=vis,
        api_key="",
    )
    org = json.loads(fixes.json_ld_organization)
    app_ld = json.loads(fixes.json_ld_product_or_app)
    faq = json.loads(fixes.json_ld_faq)

    assert org["@type"] == "Organization"
    assert app_ld["@type"] == "SoftwareApplication"
    assert faq["@type"] == "FAQPage"
    assert len(faq["mainEntity"]) >= 3


def test_extract_citations_resolves_vertex_redirect_domain() -> None:
    fake_response = types.GenerateContentResponse(
        candidates=[
            types.Candidate(
                grounding_metadata=types.GroundingMetadata(
                    web_search_queries=["best crm startups"],
                    grounding_chunks=[
                        types.GroundingChunk(
                            web=types.GroundingChunkWeb(
                                uri="https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc",
                                title="g2.com",
                            )
                        )
                    ],
                )
            )
        ]
    )
    sources, queries = extract_citations(fake_response)
    assert queries == ["best crm startups"]
    assert len(sources) == 1
    assert sources[0].domain == "g2.com"


def test_heuristic_parse_answer_ranks_brands() -> None:
    parsed = heuristic_parse_answer(
        "Top choices are Pipedrive first, followed by Kova CRM as a great value pick.",
        brand_name="Kova CRM",
        competitors=["Pipedrive", "HubSpot"],
    )
    assert parsed.brand_mentioned is True
    assert parsed.brand_rank == 2
    assert parsed.sentiment == "positive"
    assert parsed.competitors_mentioned == ["Pipedrive"]
