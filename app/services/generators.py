"""Auto-Fix Generators for GEO / AISEO: /llms.txt, JSON-LD, robots.txt, rewrites, and reports."""

from __future__ import annotations

import json
import logging
from urllib.parse import urlparse

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from app.models import (
    AnswerFirstRewrite,
    GeneratedFixes,
    ScanReport,
    TechnicalAuditResult,
    VisibilityResult,
)


class _RewriteList(BaseModel):
    rewrites: list[AnswerFirstRewrite] = Field(default_factory=list)


def generate_llms_txt(brand_name: str, url: str, industry: str, audit: TechnicalAuditResult) -> str:
    """Generate a clean, spec-aligned /llms.txt file using extracted site context."""
    ctx = audit.extracted_context
    summary = (
        ctx.description
        or ctx.title
        or f"{brand_name} provides {industry or 'modern solutions'} accessible via {url}."
    )
    links = ctx.internal_links[:8]
    link_lines = (
        "\n".join(f"- [{item['title']}]({item['url']})" for item in links)
        if links
        else f"- [Homepage]({url})\n- [Pricing]({url.rstrip('/')}/pricing)\n- [Documentation]({url.rstrip('/')}/docs)"
    )

    facts_lines = [f"- Official Website: {url}"]
    if industry:
        facts_lines.append(f"- Category: {industry}")
    if ctx.price_snippets:
        facts_lines.append(f"- Detected Pricing / Plans: {ctx.price_snippets[0]}")
    if ctx.headings:
        facts_lines.append(f"- Core Topics: {', '.join(ctx.headings[:5])}")

    return (
        f"# {brand_name}\n\n"
        f"> {summary}\n\n"
        f"## Key Facts\n"
        + "\n".join(facts_lines)
        + "\n\n"
        f"## Important Pages\n"
        f"{link_lines}\n"
    )


def generate_json_ld_snippets(
    brand_name: str,
    url: str,
    industry: str,
    audit: TechnicalAuditResult,
    rewrites: list[AnswerFirstRewrite],
) -> tuple[str, str, str]:
    """Generate ready-to-paste JSON-LD blocks for Organization, Product/App, and FAQPage."""
    ctx = audit.extracted_context
    description = ctx.description or ctx.title or f"{brand_name} official website."
    origin = f"{urlparse(url).scheme}://{urlparse(url).netloc}"

    org_schema = {
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": brand_name,
        "url": origin,
        "description": description,
        "sameAs": [
            f"https://www.linkedin.com/company/{brand_name.lower().replace(' ', '-')}",
        ],
    }

    is_software = not industry or any(
        kw in industry.lower()
        for kw in ("saas", "software", "crm", "platform", "app", "tool", "ai")
    )
    app_schema: dict[str, object] = {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication" if is_software else "Product",
        "name": brand_name,
        "url": origin,
        "description": description,
        "offers": {
            "@type": "Offer",
            "priceCurrency": "USD",
            "price": "0.00",
            "description": ctx.price_snippets[0] if ctx.price_snippets else "Replace with exact starting plan price",
        },
    }
    if is_software:
        app_schema["applicationCategory"] = industry or "BusinessApplication"
        app_schema["operatingSystem"] = "Web"

    faq_schema = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {
                "@type": "Question",
                "name": item.suggested_h2,
                "acceptedAnswer": {"@type": "Answer", "text": item.suggested_answer},
            }
            for item in rewrites
        ],
    }

    return (
        json.dumps(org_schema, indent=2),
        json.dumps(app_schema, indent=2),
        json.dumps(faq_schema, indent=2),
    )


def generate_robots_txt_snippet() -> str:
    """Return a clean robots.txt block allowing key AI search and grounding bots."""
    return (
        "# Allow AI Search & Answer Engines\n"
        "User-agent: OAI-SearchBot\n"
        "Allow: /\n\n"
        "User-agent: PerplexityBot\n"
        "Allow: /\n\n"
        "User-agent: Google-Extended\n"
        "Allow: /\n\n"
        "User-agent: Bingbot\n"
        "Allow: /\n\n"
        "User-agent: ClaudeBot\n"
        "Allow: /\n"
    )


def _deterministic_rewrites(
    brand_name: str,
    industry: str,
    competitors: list[str],
    audit: TechnicalAuditResult,
) -> list[AnswerFirstRewrite]:
    """Generate Answer-First H2/H3 Q&A blocks without requiring an LLM call."""
    ctx = audit.extracted_context
    category = industry or "solution"
    comp_text = ", ".join(competitors[:2]) if competitors else "traditional alternatives"
    price_fact = (
        ctx.price_snippets[0]
        if ctx.price_snippets
        else f"[Insert exact {brand_name} pricing, e.g., '$29/user/month with a free 14-day trial']"
    )
    desc_fact = (
        ctx.description
        or (ctx.key_paragraphs[0] if ctx.key_paragraphs else f"{brand_name} is a {category} designed for modern teams.")
    )

    return [
        AnswerFirstRewrite(
            question=f"What is {brand_name} and who is it best for?",
            current_gap="Hero copy often uses abstract slogans instead of clear entity definitions.",
            suggested_h2=f"What is {brand_name}?",
            suggested_answer=f"{brand_name} is a {category} built for teams that need fast setup. {desc_fact}",
            why_it_works="Gives RAG chunkers a clean 1-sentence entity definition they can quote verbatim.",
        ),
        AnswerFirstRewrite(
            question=f"How much does {brand_name} cost?",
            current_gap="Pricing hidden behind interactive toggles or absent from HTML causes AI hallucinations.",
            suggested_h2=f"How much does {brand_name} cost?",
            suggested_answer=(
                f"{brand_name} pricing: {price_fact}. Include exact per-seat or flat-tier numbers in plain HTML."
            ),
            why_it_works="Directly resolves buyer-intent pricing prompts and prevents outdated pricing hallucinations.",
        ),
        AnswerFirstRewrite(
            question=f"How does {brand_name} compare to {comp_text}?",
            current_gap="Missing structured comparison page or HTML table vs top AI-recommended competitors.",
            suggested_h2=f"How does {brand_name} compare to {comp_text}?",
            suggested_answer=(
                f"Compared to {comp_text}, {brand_name} focuses on [key differentiator]. "
                "Pair this paragraph with a 4-row HTML <table> comparing price, setup time, and ideal team size."
            ),
            why_it_works="AI search engines heavily cite structured comparison tables when answering 'best vs' queries.",
        ),
    ]


async def build_generated_fixes(
    brand_name: str,
    url: str,
    industry: str,
    competitors: list[str],
    audit: TechnicalAuditResult,
    visibility: VisibilityResult,
    api_key: str = "",
    model: str = "gemini-2.5-flash",
) -> GeneratedFixes:
    """Build all technical & content GEO fixes, enriching Q&A rewrites with Gemini when available."""
    rewrites = _deterministic_rewrites(brand_name, industry, competitors, audit)

    if api_key.strip():
        try:
            client = genai.Client(api_key=api_key.strip())
            missed_prompts = [p.prompt for p in visibility.prompt_results if not p.brand_mentioned]
            prompt = (
                f"Create 3 concise 'Answer-First' H2 Q&A blocks for {brand_name} ({url}, industry: {industry or 'general'}).\n"
                f"Competitors: {', '.join(competitors) if competitors else 'N/A'}.\n"
                f"Site title/description: {audit.extracted_context.title} | {audit.extracted_context.description}\n"
                f"Existing headings: {', '.join(audit.extracted_context.headings[:8])}\n"
                f"Missed AI prompts: {'; '.join(missed_prompts[:4]) or 'None'}\n\n"
                "Each rewrite must have a direct buyer question as suggested_h2 and a factual, jargon-free "
                "40-60 word suggested_answer ready for RAG extraction."
            )
            resp = await client.aio.models.generate_content(
                model=model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=_RewriteList,
                    temperature=0.3,
                ),
            )
            if resp.parsed and isinstance(resp.parsed, _RewriteList) and resp.parsed.rewrites:
                rewrites = resp.parsed.rewrites[:4]
        except Exception as exc:  # noqa: BLE001 — keep deterministic rewrites if Gemini call fails
            logging.getLogger(__name__).warning("Gemini rewrite enrichment skipped: %s", exc)

    org_ld, app_ld, faq_ld = generate_json_ld_snippets(brand_name, url, industry, audit, rewrites)
    return GeneratedFixes(
        llms_txt=generate_llms_txt(brand_name, url, industry, audit),
        json_ld_organization=org_ld,
        json_ld_product_or_app=app_ld,
        json_ld_faq=faq_ld,
        robots_txt_snippet=generate_robots_txt_snippet(),
        answer_first_rewrites=rewrites,
    )


def render_markdown_report(report: ScanReport) -> str:
    """Export a client-ready Markdown AISEO Gap & Readiness Report."""
    ta = report.technical_audit
    vis = report.visibility

    lines = [
        f"# AISEO / GEO Audit & Visibility Report: {report.brand_name}",
        f"- **Website:** {report.url}",
        f"- **Scanned At:** {report.created_at}",
        f"- **Overall AISEO Score:** {report.overall_score}/100",
        f"- **Technical AI-Readiness:** {ta.readiness_score}/100",
        f"- **AI Search Visibility:** {vis.visibility_score}/100 ({vis.mention_rate_pct}% mention rate, mode: `{vis.mode}`)",
        "",
        "## 1. Technical AI-Readiness Findings",
    ]
    for finding in ta.findings:
        tag = {"critical": "[CRITICAL]", "warning": "[WARNING]", "pass": "[PASS]"}[finding.severity]
        lines.append(f"- {tag} **{finding.title}** — {finding.detail} *Fix:* {finding.recommendation}")

    lines.extend(["", "## 2. AI Crawler Access (`robots.txt`)"])
    for bot in ta.crawler_statuses:
        lines.append(f"- `{bot.bot_name}` ({bot.owner}): **{bot.status.upper()}** ({bot.matched_rule})")

    lines.extend(["", "## 3. Gemini Visibility & Citation Matrix"])
    for probe in vis.prompt_results:
        status = (
            f"Mentioned (#{probe.brand_rank})"
            if probe.brand_mentioned and probe.brand_rank
            else ("Mentioned" if probe.brand_mentioned else "Absent")
        )
        lines.extend([
            f"### Prompt: {probe.prompt}",
            f"- **Status:** {status} | **Sentiment:** {probe.sentiment}",
        ])
        if probe.competitors_mentioned:
            lines.append(f"- **Competitors Mentioned:** {', '.join(probe.competitors_mentioned)}")
        if probe.accuracy_notes:
            lines.append(f"- **Notes:** {probe.accuracy_notes}")
        if probe.cited_sources:
            cites = ", ".join(f"[{s.domain}]({s.url})" for s in probe.cited_sources[:5])
            lines.append(f"- **Cited Sources:** {cites}")
        lines.append("")

    if vis.top_citation_domains:
        lines.extend(["## 4. Top Citation Domains to Target"])
        for dom in vis.top_citation_domains:
            lines.append(f"- `{dom.domain}` ({dom.count} citations)")
        lines.append("")

    lines.extend([
        "## 5. Ready-to-Deploy `/llms.txt`",
        "```markdown",
        report.fixes.llms_txt.strip(),
        "```",
        "",
        "## 6. Recommended Answer-First H2 Blocks",
    ])
    for rw in report.fixes.answer_first_rewrites:
        lines.extend([f"### `{rw.suggested_h2}`", rw.suggested_answer, ""])

    return "\n".join(lines)
