"""Auto-fix generators for GEO: /llms.txt, JSON-LD, robots.txt, rewrites, and reports."""

from __future__ import annotations

import json
import logging
import re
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
from app.services.auditor import AI_SEARCH_CRAWLERS, AI_TRAINING_CRAWLERS


class _RewriteList(BaseModel):
    rewrites: list[AnswerFirstRewrite] = Field(default_factory=list)


_PRICE_AMOUNT_RE = re.compile(r"(?P<sym>[$€£₹])\s?(?P<amount>\d{1,3}(?:,\d{3})+|\d+)(?P<cents>\.\d{1,2})?")
_CURRENCIES = {"$": "USD", "€": "EUR", "£": "GBP", "₹": "INR"}
_SOFTWARE_RE = re.compile(r"\b(saas|software|crm|platform|apps?|application|tools?|ai)\b", re.IGNORECASE)
_PLACEHOLDER_RE = re.compile(r"\[[^\]]{2,}\]")
_PRICE_HEADING_RE = re.compile(r"\b(cost|costs|price|prices|pricing|plans?)\b", re.IGNORECASE)

Notes = dict[str, list[str]]


def _add_note(notes: Notes, key: str, text: str) -> None:
    notes.setdefault(key, []).append(text)


def _origin(url: str) -> str:
    parsed = urlparse(url)
    return f"{parsed.scheme}://{parsed.netloc}" if parsed.netloc else url.rstrip("/")


def _parse_price(snippets: list[str]) -> tuple[str, str, str] | None:
    """First explicit amount in the page's pricing sentences: (amount, ISO currency, symbol)."""
    for snippet in snippets:
        match = _PRICE_AMOUNT_RE.search(snippet)
        if match:
            amount = match.group("amount").replace(",", "") + (match.group("cents") or "")
            return amount, _CURRENCIES[match.group("sym")], match.group("sym")
    return None


def _site_summary(brand_name: str, industry: str, audit: TechnicalAuditResult) -> str | None:
    """One factual sentence about the site, taken from the page itself."""
    ctx = audit.extracted_context
    if ctx.description:
        return ctx.description
    for paragraph in ctx.key_paragraphs:
        if len(paragraph.split()) >= 8:
            return paragraph
    return None


def generate_llms_txt(
    brand_name: str,
    url: str,
    industry: str,
    audit: TechnicalAuditResult,
    notes: Notes | None = None,
) -> str:
    """Spec-aligned /llms.txt that only links pages actually found on the site."""
    ctx = audit.extracted_context
    notes = notes if notes is not None else {}
    origin = _origin(url)

    summary = _site_summary(brand_name, industry, audit)
    if not summary:
        summary = ctx.title or brand_name
        _add_note(
            notes,
            "llms_txt",
            "Your page has no meta description, so the summary line is just your title. "
            "Replace it with one plain sentence about what you offer and who it's for.",
        )

    home = {"title": "Homepage", "url": f"{origin}/"}
    links = [home] + [
        link for link in ctx.internal_links if link["url"].rstrip("/") != origin
    ][:8]
    if len(links) == 1:
        _add_note(
            notes,
            "llms_txt",
            "We only found your homepage. Add links to your pricing, product and docs pages "
            "under “Important Pages”.",
        )
    link_lines = "\n".join(f"- [{item['title']}]({item['url']})" for item in links)

    facts_lines = [f"- Website: {origin}/"]
    if industry:
        facts_lines.append(f"- Category: {industry}")
    if ctx.price_snippets:
        facts_lines.append(f"- Pricing: {ctx.price_snippets[0]}")

    return (
        f"# {brand_name}\n\n"
        f"> {summary}\n\n"
        "## Key Facts\n"
        + "\n".join(facts_lines)
        + "\n\n"
        "## Important Pages\n"
        f"{link_lines}\n"
    )


def generate_json_ld_snippets(
    brand_name: str,
    url: str,
    industry: str,
    audit: TechnicalAuditResult,
    rewrites: list[AnswerFirstRewrite],
    notes: Notes | None = None,
) -> tuple[str, str, str]:
    """Organization, Product/SoftwareApplication and FAQPage JSON-LD built only from page facts."""
    ctx = audit.extracted_context
    notes = notes if notes is not None else {}
    origin = _origin(url)
    description = _site_summary(brand_name, industry, audit) or ctx.title or brand_name

    # Organization
    org_schema: dict[str, object] = {
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": brand_name,
        "url": origin,
        "description": description,
    }
    if ctx.social_profiles:
        org_schema["sameAs"] = ctx.social_profiles
    else:
        _add_note(
            notes,
            "json_ld_organization",
            "No social profile links were found on the page. Add a \"sameAs\" list with your "
            "official LinkedIn, X or GitHub URLs so AI engines can confirm who you are.",
        )

    # Product / SoftwareApplication
    is_software = not industry or bool(_SOFTWARE_RE.search(industry))
    app_schema: dict[str, object] = {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication" if is_software else "Product",
        "name": brand_name,
        "url": origin,
        "description": description,
    }
    if is_software:
        app_schema["applicationCategory"] = "BusinessApplication"
        app_schema["operatingSystem"] = "Web"
        if not industry:
            _add_note(
                notes,
                "json_ld_product_or_app",
                "We assumed this is web software. If you sell a physical product or a service, "
                "change \"@type\" to \"Product\" or \"Service\" and remove applicationCategory "
                "and operatingSystem.",
            )
    price = _parse_price(ctx.price_snippets)
    if price:
        amount, currency, symbol = price
        offer: dict[str, object] = {"@type": "Offer", "price": amount, "priceCurrency": currency}
        if ctx.price_snippets:
            offer["description"] = ctx.price_snippets[0]
        app_schema["offers"] = offer
        if symbol == "$":
            _add_note(
                notes,
                "json_ld_product_or_app",
                f"Price {symbol}{amount} was read from your page and assumed to be USD. "
                "Change priceCurrency if you bill in another dollar currency.",
            )
    else:
        _add_note(
            notes,
            "json_ld_product_or_app",
            "No price was found on the page, so \"offers\" is left out rather than guessed. "
            "Add an Offer with your real starting price once it's published on the page.",
        )

    # FAQPage: questions already answered on the page first, then new suggestions.
    entries: list[tuple[str, str]] = [(qa["question"], qa["answer"]) for qa in ctx.qa_pairs]
    seen = {q.strip().lower() for q, _ in entries}
    suggested = 0
    for rw in rewrites:
        if rw.suggested_h2.strip().lower() not in seen:
            entries.append((rw.suggested_h2, rw.suggested_answer))
            seen.add(rw.suggested_h2.strip().lower())
            suggested += 1
    faq_json = ""
    if entries:
        faq_json = json.dumps(
            {
                "@context": "https://schema.org",
                "@type": "FAQPage",
                "mainEntity": [
                    {
                        "@type": "Question",
                        "name": question,
                        "acceptedAnswer": {"@type": "Answer", "text": answer},
                    }
                    for question, answer in entries
                ],
            },
            indent=2,
            ensure_ascii=False,
        )
        if suggested:
            _add_note(
                notes,
                "json_ld_faq",
                (
                    "Includes 1 suggested question that isn't on your page yet. Add it"
                    if suggested == 1
                    else f"Includes {suggested} suggested questions that aren't on your page yet. Add them"
                )
                + " to the page first: FAQ markup must match what visitors can see.",
            )
    else:
        _add_note(
            notes,
            "json_ld_faq",
            "No question-and-answer content was found to mark up. Add a few buyer questions "
            "with direct answers to the page, then re-scan to generate this block.",
        )

    return (
        json.dumps(org_schema, indent=2, ensure_ascii=False),
        json.dumps(app_schema, indent=2, ensure_ascii=False),
        faq_json,
    )


def generate_robots_txt_snippet(notes: Notes | None = None, sitemap_url: str = "") -> str:
    """Allow block covering AI search bots, plus an optional commented section for training bots.

    When the site has a sitemap that robots.txt doesn't list yet, a `Sitemap:` line is added.
    """
    notes = notes if notes is not None else {}
    lines = ["# Allow AI search and answer engines"]
    for bot_name, owner in AI_SEARCH_CRAWLERS:
        lines.extend([f"# {owner}", f"User-agent: {bot_name}", "Allow: /", ""])
    lines.extend([
        "# Optional: AI model training bots (worth 0 search points).",
        "# Uncomment to allow your content to be used for AI model training.",
    ])
    for bot_name, owner in AI_TRAINING_CRAWLERS:
        lines.extend([f"# {owner}", f"# User-agent: {bot_name}", "# Allow: /", ""])
    if sitemap_url:
        lines.extend(["# Tell every bot where your list of pages is", f"Sitemap: {sitemap_url}", ""])
    _add_note(
        notes,
        "robots_txt_snippet",
        "Remove any existing \"Disallow: /\" rules for search bots as well. An allow block "
        "doesn't reliably override them.",
    )
    _add_note(
        notes,
        "robots_txt_snippet",
        "Training bots (GPTBot, ClaudeBot, Google-Extended) are commented out by default; "
        "opting out of model training does not affect AI search visibility.",
    )
    return "\n".join(lines).rstrip() + "\n"


def _deterministic_rewrites(
    brand_name: str,
    industry: str,
    competitors: list[str],
    audit: TechnicalAuditResult,
    notes: Notes | None = None,
) -> list[AnswerFirstRewrite]:
    """Question-heading suggestions built only from the page's own wording.

    A suggestion is skipped when the page already answers that question, and nothing
    is invented: where the page lacks the facts, a note tells the user what to write.
    """
    ctx = audit.extracted_context
    notes = notes if notes is not None else {}
    headings = [h.lower() for h in ctx.headings]
    brand = brand_name.lower()
    rewrites: list[AnswerFirstRewrite] = []

    summary = _site_summary(brand_name, industry, audit)
    has_definition = any("what is" in h and brand in h for h in headings)
    if summary and not has_definition:
        rewrites.append(
            AnswerFirstRewrite(
                question=f"What is {brand_name}?",
                current_gap=f"No heading on the page answers “What is {brand_name}?”.",
                suggested_h2=f"What is {brand_name}?",
                suggested_answer=summary,
                why_it_works="Gives AI engines a one-paragraph definition they can quote as-is.",
            )
        )
    elif not summary and not has_definition:
        _add_note(
            notes,
            "answer_first_rewrites",
            f"Add a “What is {brand_name}?” section: one or two plain sentences on what you "
            "offer and who it's for. We couldn't find a description on the page to draft it from.",
        )

    has_price_heading = any(_PRICE_HEADING_RE.search(h) for h in headings)
    if ctx.price_snippets and not has_price_heading:
        rewrites.append(
            AnswerFirstRewrite(
                question=f"How much does {brand_name} cost?",
                current_gap="Pricing is mentioned on the page, but not under a heading that matches how buyers ask.",
                suggested_h2=f"How much does {brand_name} cost?",
                suggested_answer=" ".join(ctx.price_snippets[:2]),
                why_it_works="Answers pricing questions directly, which reduces wrong prices in AI answers.",
            )
        )
    elif not ctx.price_snippets and not has_price_heading:
        _add_note(
            notes,
            "answer_first_rewrites",
            f"No pricing was found on the page. Add a “How much does {brand_name} cost?” "
            "section with your real prices; AI engines often guess wrong when it's missing.",
        )

    rivals = ", ".join(competitors[:2])
    _add_note(
        notes,
        "answer_first_rewrites",
        (
            f"Add a “{brand_name} vs {rivals}” section in your own words, with a small table "
            "(price, setup time, best for). We can't write it without knowing what sets you apart."
        )
        if rivals
        else (
            "Add a short comparison with the alternatives buyers consider, in your own words, "
            "with a small table (price, setup time, best for)."
        ),
    )
    return rewrites


def _usable_rewrite(rw: AnswerFirstRewrite) -> bool:
    """Reject model output that contains bracketed placeholders or is empty."""
    text = f"{rw.suggested_h2} {rw.suggested_answer}"
    return bool(rw.suggested_h2.strip() and rw.suggested_answer.strip()) and not _PLACEHOLDER_RE.search(text)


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
    notes: Notes = {}
    rewrites = _deterministic_rewrites(brand_name, industry, competitors, audit, notes)

    if api_key.strip():
        try:
            client = genai.Client(api_key=api_key.strip())
            missed_prompts = [p.prompt for p in visibility.prompt_results if not p.brand_mentioned and not p.error and p.mode != "demo"]
            prompt = (
                f"Create 3 concise 'Answer-First' H2 Q&A blocks for {brand_name} ({url}, industry: {industry or 'general'}).\n"
                f"Competitors: {', '.join(competitors) if competitors else 'N/A'}.\n"
                f"Site title/description: {audit.extracted_context.title} | {audit.extracted_context.description}\n"
                f"Existing headings: {', '.join(audit.extracted_context.headings[:8])}\n"
                f"Missed AI prompts: {'; '.join(missed_prompts[:4]) or 'None'}\n\n"
                "Each rewrite must have a direct buyer question as suggested_h2 and a factual, jargon-free "
                "40-60 word suggested_answer ready for RAG extraction.\n"
                "Use only facts stated in the site details above. Never invent prices, features, "
                "customers or claims, and never write bracketed placeholders. If the details don't "
                "support an answer, leave that question out."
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
            if resp.parsed and isinstance(resp.parsed, _RewriteList):
                usable = [rw for rw in resp.parsed.rewrites if _usable_rewrite(rw)]
                if usable:
                    rewrites = usable[:4]
        except Exception as exc:  # noqa: BLE001 — keep deterministic rewrites if Gemini call fails
            logging.getLogger(__name__).warning("Gemini rewrite enrichment skipped: %s", exc)

    org_ld, app_ld, faq_ld = generate_json_ld_snippets(
        brand_name, url, industry, audit, rewrites, notes
    )
    return GeneratedFixes(
        llms_txt=generate_llms_txt(brand_name, url, industry, audit, notes),
        json_ld_organization=org_ld,
        json_ld_product_or_app=app_ld,
        json_ld_faq=faq_ld,
        robots_txt_snippet=generate_robots_txt_snippet(
            notes,
            sitemap_url=(
                audit.sitemap.url
                if audit.sitemap.exists and not audit.sitemap.error and not audit.sitemap.listed_in_robots
                else ""
            ),
        ),
        answer_first_rewrites=rewrites,
        notes=notes,
    )


def render_markdown_report(report: ScanReport) -> str:
    """Export a client-ready Markdown AI Visibility & Readiness Report."""
    from app.services.visibility import measured_report

    report = measured_report(report)
    ta = report.technical_audit
    vis = report.visibility

    lines = [
        f"# AI Visibility & Readiness Report: {report.brand_name}",
        f"- **Website:** {report.url}",
        f"- **Scanned At:** {report.created_at}",
        f"- **Overall score:** {report.overall_score}/100",
        f"- **Technical AI-Readiness:** {ta.readiness_score}/100",
        (f"- **AI Search Visibility:** {vis.visibility_score}/100 ({vis.mention_rate_pct}% mention rate)"
         if vis.visibility_score is not None else "- **AI visibility was not measured.** This score covers site readiness only."),
        "",
        "## 1. Technical AI-Readiness Findings",
    ]
    for finding in ta.findings:
        tag = {"critical": "[CRITICAL]", "warning": "[WARNING]", "pass": "[PASS]"}[finding.severity]
        lines.append(f"- {tag} **{finding.title}** — {finding.detail} *Fix:* {finding.recommendation}")

    if ta.render_check.page_checks:
        lines.extend(["", "## Page checks", "HTML signals only. Separate from the readiness score."])
        for check in ta.render_check.page_checks:
            status = {"found": "Found", "review": "Review", "na": "Not applicable"}[check.state]
            lines.append(f"- [{status}] **{check.area} / {check.label}** — {check.detail}. {check.fix}".rstrip())

    lines.extend(["", "## 2. AI Crawler Access (`robots.txt`)"])
    for bot in ta.crawler_statuses:
        lines.append(f"- `{bot.bot_name}` ({bot.owner}): **{bot.status.upper()}** ({bot.matched_rule})")

    lines.extend(["", "## 3. Measured AI answers and citations" if vis.prompt_results else "## 3. No measured AI answers"])
    for probe in vis.prompt_results:
        status = (
            f"Mentioned (#{probe.brand_rank})"
            if probe.brand_mentioned and probe.brand_rank
            else ("Mentioned" if probe.brand_mentioned else "Absent")
        )
        lines.extend([
            f"### {probe.engine.upper()} · {probe.prompt}",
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
