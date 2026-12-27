"""Tests for GEO fix generators, visibility aggregation, and provider parsing."""

import json
import re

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
    assert len(faq["mainEntity"]) >= 2
    # Facts come from the page: the real $29 price, no placeholders, no invented profiles.
    assert app_ld["offers"]["price"] == "29"
    assert app_ld["offers"]["priceCurrency"] == "USD"
    assert "sameAs" not in org
    everything = " ".join(
        [fixes.llms_txt, fixes.json_ld_organization, fixes.json_ld_product_or_app, fixes.json_ld_faq]
        + [f"{rw.suggested_h2} {rw.suggested_answer}" for rw in fixes.answer_first_rewrites]
    )
    # A "[...]" on one line that isn't a Markdown link is a placeholder (JSON arrays span lines).
    assert not re.search(r"\[[^\]\n]{2,}\](?!\()", everything)
    assert "0.00" not in everything
    assert "linkedin.com" not in everything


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


def test_generated_robots_block_unblocks_every_audited_bot() -> None:
    from app.services.auditor import AI_SEARCH_CRAWLERS, parse_robots_txt
    from app.services.generators import generate_robots_txt_snippet

    snippet = generate_robots_txt_snippet()
    statuses = parse_robots_txt(snippet)
    assert {s.bot_name for s in statuses if s.purpose == "search" and s.status == "allowed"} == {
        name for name, _ in AI_SEARCH_CRAWLERS
    }
    assert "# Uncomment to allow your content to be used for AI model training." in snippet


def test_extractor_keeps_whole_sentences_real_links_and_page_qa() -> None:
    html = """
    <html><head><title>Bloom</title>
    <meta name="description" content="Handmade planters shipped across the UK from £18."></head>
    <body><nav><a href="/login">Log in</a><a href="/privacy">Privacy</a><a href="/shop">Shop planters</a>
    <a href="/pricing">Pricing</a></nav>
    <h2>Do you ship to Europe?</h2><p>Yes, we ship to most EU countries within five working days.</p>
    <a href="https://www.instagram.com/bloomplanters">Instagram</a>
    <a href="https://twitter.com/intent/tweet?url=x">Share</a></body></html>
    """
    _, _, _, ctx = analyze_html_document(html, "https://bloom.test/")

    assert ctx.price_snippets == ["Handmade planters shipped across the UK from £18."]
    assert [link["title"] for link in ctx.internal_links] == ["Shop planters", "Pricing"]
    assert ctx.social_profiles == ["https://www.instagram.com/bloomplanters"]
    assert ctx.qa_pairs == [
        {
            "question": "Do you ship to Europe?",
            "answer": "Yes, we ship to most EU countries within five working days.",
        }
    ]


@pytest.mark.asyncio
async def test_fixes_never_invent_price_profiles_or_faq() -> None:
    html = "<html><head><title>Acme Studio</title></head><body><h1>Acme Studio</h1><p>Welcome.</p></body></html>"
    render, schema, af, ctx = analyze_html_document(html, "https://acme.test/")
    audit = TechnicalAuditResult(
        readiness_score=0,
        render_check=render,
        llms_txt=LlmsTxtCheck(exists=False, url="https://acme.test/llms.txt"),
        schema_check=schema,
        answer_first=af,
        extracted_context=ctx,
    )
    vis = aggregate_visibility([], "Acme Studio", [], DemoVisibilityProvider())
    fixes = await build_generated_fixes(
        brand_name="Acme Studio", url="https://acme.test/", industry="", competitors=[],
        audit=audit, visibility=vis, api_key="",
    )

    app_ld = json.loads(fixes.json_ld_product_or_app)
    assert "offers" not in app_ld
    assert "sameAs" not in json.loads(fixes.json_ld_organization)
    assert fixes.json_ld_faq == ""
    assert fixes.answer_first_rewrites == []
    assert "/pricing" not in fixes.llms_txt and "/docs" not in fixes.llms_txt
    # Each gap is explained instead of filled with a guess.
    assert {"json_ld_product_or_app", "json_ld_organization", "json_ld_faq", "answer_first_rewrites"} <= set(
        fixes.notes
    )


def test_default_prompts_never_use_this_category() -> None:
    from app.models import AnswerFirstMetrics, LlmsTxtCheck, RenderCheck, SchemaCheck, TechnicalAuditResult
    from app.services.visibility import build_default_prompts

    audit = TechnicalAuditResult(
        readiness_score=50,
        crawler_statuses=[],
        schema_check=SchemaCheck(),
        llms_txt=LlmsTxtCheck(url="https://acme.dev/llms.txt", exists=False),
        render_check=RenderCheck(final_url="https://acme.dev", status_code=200, ssr_extractable=True),
        answer_first=AnswerFirstMetrics(),
    )
    prompts = build_default_prompts("Acme", "", [], audit)
    assert len(prompts) >= 3
    assert all("this category" not in p.lower() for p in prompts)

