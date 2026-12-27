"""3D Citation Constellation graph builder and Kova CRM interactive sandbox dataset."""

from __future__ import annotations

from collections import defaultdict

from bs4 import BeautifulSoup

from app.services.page_checks import inspect_page
from app.models import (
    SitemapCheck,
    AnswerFirstMetrics,
    BrandTrendPoint,
    AnswerFirstRewrite,
    AuditFinding,
    CitedSource,
    CompetitorShare,
    CrawlerRuleStatus,
    DomainCount,
    EngineSummary,
    ExtractedSiteContext,
    GeneratedFixes,
    GraphLink,
    GraphNode,
    GraphPayload,
    LlmsTxtCheck,
    OutreachTarget,
    PromptProbeResult,
    RenderCheck,
    ScanReport,
    SchemaCheck,
    TechnicalAuditResult,
    VisibilityResult,
)
from app.services.auditor import sitemap_finding
from app.services.scoring import compute_overall_score

# Example sitemap: found, but not listed in robots.txt, so the finding shows an optional tip.
_KOVA_SITEMAP = SitemapCheck(
    checked=True,
    exists=True,
    url="https://kovacrm.com/sitemap.xml",
    source="default location",
    listed_in_robots=False,
    url_count=48,
    has_lastmod=True,
)


def build_citation_graph(report: ScanReport) -> GraphPayload:
    """Transform a ScanReport into typed 3D nodes and links for force-directed visualization."""
    nodes: dict[str, GraphNode] = {}
    links: list[GraphLink] = []
    seen_links: set[tuple[str, str, str]] = set()

    def add_link(source: str, target: str, kind: str, weight: float = 1.0) -> None:
        key = (source, target, kind)
        if key not in seen_links:
            seen_links.add(key)
            links.append(GraphLink(source=source, target=target, kind=kind, weight=weight))  # type: ignore[arg-type]

    brand_id = f"brand:{report.brand_name.lower()}"
    nodes[brand_id] = GraphNode(
        id=brand_id,
        label=report.brand_name,
        kind="brand",
        status="target",
        weight=2.4,
        metadata={
            "url": report.url,
            "overall_score": report.overall_score,
            "readiness_score": report.technical_audit.readiness_score,
            "visibility_score": report.visibility.visibility_score,
            "mention_rate_pct": report.visibility.mention_rate_pct,
        },
    )

    domain_urls: dict[str, list[dict[str, str]]] = defaultdict(list)
    domain_counts: dict[str, int] = defaultdict(int)
    comp_mentions: dict[str, int] = defaultdict(int)

    for share in report.visibility.competitor_shares:
        if not share.is_target_brand:
            comp_mentions[share.name] = share.mentions

    for idx, probe in enumerate(report.visibility.prompt_results):
        prompt_id = f"prompt:{probe.engine}:{idx}"
        engine_prefix = f"[{probe.engine.upper()}] " if len(report.visibility.engines_used) > 1 else ""
        nodes[prompt_id] = GraphNode(
            id=prompt_id,
            label=f"{engine_prefix}{probe.prompt}",
            kind="prompt",
            status="mentioned" if probe.brand_mentioned else "absent",
            weight=1.35,
            metadata={
                "prompt": probe.prompt,
                "engine": probe.engine,
                "cached": probe.cached,
                "brand_mentioned": probe.brand_mentioned,
                "brand_rank": probe.brand_rank,
                "sentiment": probe.sentiment,
                "accuracy_notes": probe.accuracy_notes,
                "raw_answer": probe.raw_answer,
                "mentioned_brands": probe.mentioned_brands,
            },
        )

        if probe.brand_mentioned:
            rank_weight = max(0.8, 2.0 - ((probe.brand_rank or 3) - 1) * 0.35)
            add_link(prompt_id, brand_id, "recommends", weight=rank_weight)

        for comp in probe.competitors_mentioned:
            comp_id = f"competitor:{comp.lower()}"
            if comp_id not in nodes:
                mentions = max(1, comp_mentions.get(comp, 1))
                nodes[comp_id] = GraphNode(
                    id=comp_id,
                    label=comp,
                    kind="competitor",
                    status="neutral",
                    weight=1.2 + min(1.0, mentions * 0.25),
                    metadata={"mentions": mentions},
                )
            add_link(prompt_id, comp_id, "recommends", weight=1.1)

        for src in probe.cited_sources:
            dom = src.domain or "unknown"
            dom_id = f"domain:{dom}"
            domain_counts[dom] += 1
            if len(domain_urls[dom]) < 5:
                domain_urls[dom].append({"title": src.title, "url": src.url})

            add_link(prompt_id, dom_id, "cites", weight=1.0)
            if probe.brand_mentioned:
                add_link(dom_id, brand_id, "supports", weight=0.9)
            for comp in probe.competitors_mentioned[:2]:
                add_link(dom_id, f"competitor:{comp.lower()}", "supports", weight=0.8)

    for dom, count in domain_counts.items():
        dom_id = f"domain:{dom}"
        nodes[dom_id] = GraphNode(
            id=dom_id,
            label=dom,
            kind="domain",
            status="neutral",
            weight=1.0 + min(1.2, count * 0.25),
            metadata={"domain": dom, "citation_count": count, "urls": domain_urls[dom]},
        )

    # Ensure specified competitors exist in graph even with 0 mentions
    for comp in report.competitors:
        comp_id = f"competitor:{comp.lower()}"
        if comp_id not in nodes:
            nodes[comp_id] = GraphNode(
                id=comp_id,
                label=comp,
                kind="competitor",
                status="neutral",
                weight=1.0,
                metadata={"mentions": 0},
            )

    return GraphPayload(
        scan_id=report.id,
        brand_name=report.brand_name,
        nodes=list(nodes.values()),
        links=links,
    )


def build_kova_sandbox_report() -> ScanReport:
    """Return a rich Kova CRM showcase dataset for the interactive 3D sandbox."""
    audit = TechnicalAuditResult(
        readiness_score=0,  # replaced below with the real scorer's total for these metrics
        render_check=RenderCheck(
            status_code=200,
            final_url="https://kovacrm.com/",
            # The sandbox demonstrates the same inspection logic on an illustrative page.
            page_checks=inspect_page(BeautifulSoup(
                '<html lang="en"><head><title>Kova CRM — Modern Revenue Pipelines</title>'
                '<meta name="description" content="A CRM for modern revenue teams.">'
                '<meta name="viewport" content="width=device-width, initial-scale=1">'
                '<meta property="og:title" content="Kova CRM"></head>'
                '<body><h1>Kova CRM</h1><img src="/tour.png">'
                '<label>Work email<input type="email"></label></body></html>', "html.parser"
            )),
            ssr_extractable=True,
            detected_spa_shell=False,
            meta_title="Kova CRM — Modern Revenue Pipelines",
            meta_description="Empowering synergy for modern revenue teams with seamless pipelines.",
            canonical_url="https://kovacrm.com/",
        ),
        crawler_statuses=[
            CrawlerRuleStatus(
                bot_name="Googlebot",
                owner="Google · Search & AI Overviews",
                status="allowed",
                matched_rule="User-agent: * (root '/' not restricted)",
                purpose="search",
            ),
            CrawlerRuleStatus(
                bot_name="Bingbot",
                owner="Microsoft · Bing, Copilot & ChatGPT index",
                status="allowed",
                matched_rule="User-agent: * (root '/' not restricted)",
                purpose="search",
            ),
            CrawlerRuleStatus(
                bot_name="OAI-SearchBot",
                owner="OpenAI · search results",
                status="blocked",
                matched_rule="User-agent: OAI-SearchBot -> Disallow: /",
                purpose="search",
            ),
            CrawlerRuleStatus(
                bot_name="ChatGPT-User",
                owner="OpenAI · live user browsing",
                status="allowed",
                matched_rule="User-agent: * (root '/' not restricted)",
                purpose="search",
            ),
            CrawlerRuleStatus(
                bot_name="PerplexityBot",
                owner="Perplexity · search index",
                status="allowed",
                matched_rule="User-agent: * (root '/' not restricted)",
                purpose="search",
            ),
            CrawlerRuleStatus(
                bot_name="Perplexity-User",
                owner="Perplexity · live user fetch",
                status="allowed",
                matched_rule="User-agent: * (root '/' not restricted)",
                purpose="search",
            ),
            CrawlerRuleStatus(
                bot_name="Claude-SearchBot",
                owner="Anthropic · search results",
                status="unspecified",
                matched_rule="No matching rule (default allow)",
                purpose="search",
            ),
            CrawlerRuleStatus(
                bot_name="Claude-User",
                owner="Anthropic · live user fetch",
                status="unspecified",
                matched_rule="No matching rule (default allow)",
                purpose="search",
            ),
            CrawlerRuleStatus(
                bot_name="GPTBot",
                owner="OpenAI · model training",
                status="blocked",
                matched_rule="User-agent: GPTBot -> Disallow: /",
                purpose="training",
            ),
            CrawlerRuleStatus(
                bot_name="ClaudeBot",
                owner="Anthropic · model training",
                status="unspecified",
                matched_rule="No matching rule (default allow)",
                purpose="training",
            ),
            CrawlerRuleStatus(
                bot_name="Google-Extended",
                owner="Google · Gemini model training",
                status="allowed",
                matched_rule="User-agent: * (root '/' not restricted)",
                purpose="training",
            ),
        ],
        llms_txt=LlmsTxtCheck(exists=False, url="https://kovacrm.com/llms.txt"),
        sitemap=_KOVA_SITEMAP,
        schema_check=SchemaCheck(
            found_types=["Organization"],
            block_count=1,
            missing_recommended=["FAQPage", "Product/SoftwareApplication"],
        ),
        answer_first=AnswerFirstMetrics(
            word_count=410,
            h1_count=1,
            h2_h3_count=6,
            question_headings=["How does Kova CRM integrate with Slack?"],
            question_heading_ratio=0.17,
            table_count=0,
            list_count=2,
            avg_paragraph_words=52.0,
            has_pricing_signals=False,
        ),
        findings=[
            AuditFinding(
                category="crawlers",
                severity="critical",
                title="1 AI search bot blocked in robots.txt",
                detail="Blocked: OAI-SearchBot. (The training bot GPTBot is also blocked.)",
                recommendation="Unblock OAI-SearchBot on public product, pricing, and docs routes.",
            ),
            sitemap_finding(_KOVA_SITEMAP),
            AuditFinding(
                category="schema",
                severity="warning",
                title="Some structured data is missing",
                detail="Found: Organization. Missing: FAQPage, Product/SoftwareApplication.",
                recommendation="Add SoftwareApplication with explicit $29/mo Offer and FAQPage schema.",
            ),
            AuditFinding(
                category="llms_txt",
                severity="warning",
                title="No /llms.txt",
                detail="Nothing found at https://kovacrm.com/llms.txt.",
                recommendation="Publish the generated /llms.txt at your domain root.",
            ),
            AuditFinding(
                category="content",
                severity="warning",
                title="Content is hard for AI to quote",
                detail="Missing: question-style headings, pricing in the HTML, quotable facts.",
                recommendation="Add buyer-question headings with direct answers, including pricing ($29/user/mo), and a comparison table.",
            ),
            AuditFinding(
                category="rendering",
                severity="pass",
                title="AI bots can read this page without JavaScript",
                detail="410 words are in the raw HTML the server sends.",
                recommendation="Move the pricing toggle text into that HTML as well.",
            ),
        ],
        extracted_context=ExtractedSiteContext(
            title="Kova CRM — Modern Revenue Pipelines",
            description="Kova CRM helps 10-person remote teams close deals in 15 minutes of setup.",
            headings=["Seamless Pipelines", "Automated Follow-ups", "How does Kova CRM integrate with Slack?"],
            price_snippets=["$29 per user/month ($290 total for 10 users)"],
        ),
    )

    prompts = [
        PromptProbeResult(
            prompt="Best CRM under $50/month for a 10-person remote team?",
            web_search_queries=["best crm under $50 per user", "crm for small remote teams 2026", "affordable crm comparison"],
            engine="gemini",
            mode="demo",
            raw_answer=(
                "For a 10-person remote team under $50/month, leading options cited across reviews are "
                "Pipedrive, HubSpot Starter, and Zoho CRM. Pipedrive stands out for visual deal pipelines."
            ),
            brand_mentioned=False,
            brand_rank=None,
            sentiment="absent",
            accuracy_notes="Kova CRM omitted despite $29/mo pricing fitting the query.",
            mentioned_brands=["Pipedrive", "HubSpot", "Zoho"],
            competitors_mentioned=["Pipedrive", "HubSpot", "Zoho"],
            cited_sources=[
                CitedSource(title="G2 Best Small Business CRMs", url="https://www.g2.com/categories/crm", domain="g2.com"),
                CitedSource(title="Forbes Best CRMs 2026", url="https://www.forbes.com/advisor/business/software/best-crm/", domain="forbes.com"),
                CitedSource(title="r/SaaS CRM Recommendations", url="https://www.reddit.com/r/SaaS/", domain="reddit.com"),
            ],
        ),
        PromptProbeResult(
            prompt="Lightweight CRM for startups with 15-minute setup",
            web_search_queries=["easy setup crm for startups", "lightweight crm reddit"],
            engine="perplexity",
            mode="demo",
            raw_answer=(
                "Startups looking for lightweight CRMs typically compare HubSpot, Pipedrive, and Attio. "
                "Community threads emphasize fast CSV import and native Slack alerts."
            ),
            brand_mentioned=False,
            brand_rank=None,
            sentiment="absent",
            accuracy_notes="Competitors dominate listicle and Reddit consensus citations.",
            mentioned_brands=["HubSpot", "Pipedrive"],
            competitors_mentioned=["HubSpot", "Pipedrive"],
            cited_sources=[
                CitedSource(title="r/startups CRM Thread", url="https://www.reddit.com/r/startups/", domain="reddit.com"),
                CitedSource(title="Capterra Startup CRM List", url="https://www.capterra.com/customer-relationship-management-software/", domain="capterra.com"),
            ],
        ),
        PromptProbeResult(
            prompt="How much does Kova CRM cost for 10 users?",
            web_search_queries=["kova crm pricing", "kova crm price per user"],
            engine="openai",
            mode="demo",
            raw_answer=(
                "Public third-party directories list Kova CRM around $99/month, though official pricing "
                "is behind an interactive page widget and needs clearer verification."
            ),
            brand_mentioned=True,
            brand_rank=1,
            sentiment="neutral",
            accuracy_notes="HALLUCINATION RISK: AI stated $99/mo instead of actual $29/user/mo.",
            mentioned_brands=["Kova CRM"],
            competitors_mentioned=[],
            cited_sources=[
                CitedSource(title="Kova CRM Homepage", url="https://kovacrm.com/", domain="kovacrm.com"),
                CitedSource(title="G2 Kova CRM Profile", url="https://www.g2.com/products/kova-crm", domain="g2.com"),
            ],
        ),
        PromptProbeResult(
            prompt="Kova CRM vs Pipedrive for B2B sales teams",
            web_search_queries=["kova crm vs pipedrive", "pipedrive alternatives b2b"],
            engine="gemini",
            mode="demo",
            raw_answer=(
                "Pipedrive offers mature marketplace integrations, while Kova CRM is positioned as a simpler "
                "alternative for small remote teams."
            ),
            brand_mentioned=True,
            brand_rank=2,
            sentiment="positive",
            accuracy_notes="Appeared #2 behind Pipedrive; needs structured HTML comparison table.",
            mentioned_brands=["Pipedrive", "Kova CRM"],
            competitors_mentioned=["Pipedrive"],
            cited_sources=[
                CitedSource(title="G2 Comparison", url="https://www.g2.com/compare/pipedrive-vs-kova", domain="g2.com"),
                CitedSource(title="SaaSworthy CRM Reviews", url="https://www.saasworthy.com/", domain="saasworthy.com"),
            ],
        ),
    ]

    visibility = VisibilityResult(
        mode="demo",
        model_used="kova-sandbox (Gemini + Perplexity + OpenAI simulation)",
        engines_used=["gemini", "perplexity", "openai"],
        engine_breakdown=[
            EngineSummary(engine="gemini", mode="demo", model_used="demo-gemini", visibility_score=43, mention_rate_pct=50.0, avg_rank=2.0, prompt_count=2),
            EngineSummary(engine="perplexity", mode="demo", model_used="demo-perplexity", visibility_score=0, mention_rate_pct=0.0, avg_rank=None, prompt_count=1),
            EngineSummary(engine="openai", mode="demo", model_used="demo-openai", visibility_score=100, mention_rate_pct=100.0, avg_rank=1.0, prompt_count=1),
        ],
        visibility_score=None,
        mention_rate_pct=50.0,
        avg_rank=1.5,
        competitor_shares=[
            CompetitorShare(name="Pipedrive", is_target_brand=False, mentions=3, share_pct=33.3),
            CompetitorShare(name="Kova CRM", is_target_brand=True, mentions=2, share_pct=22.2),
            CompetitorShare(name="HubSpot", is_target_brand=False, mentions=2, share_pct=22.2),
            CompetitorShare(name="Zoho", is_target_brand=False, mentions=1, share_pct=11.1),
        ],
        top_citation_domains=[
            DomainCount(domain="g2.com", count=3),
            DomainCount(domain="reddit.com", count=2),
            DomainCount(domain="forbes.com", count=1),
            DomainCount(domain="capterra.com", count=1),
        ],
        top_citation_urls=[
            CitedSource(title="G2 Best Small Business CRMs", url="https://www.g2.com/categories/crm", domain="g2.com"),
            CitedSource(title="Forbes Best CRMs 2026", url="https://www.forbes.com/advisor/business/software/best-crm/", domain="forbes.com"),
            CitedSource(title="r/SaaS CRM Recommendations", url="https://www.reddit.com/r/SaaS/", domain="reddit.com"),
            CitedSource(title="Capterra Startup CRM List", url="https://www.capterra.com/customer-relationship-management-software/", domain="capterra.com"),
        ],
        prompt_results=prompts,
    )

    rewrites = [
        AnswerFirstRewrite(
            question="How much does Kova CRM cost for a 10-person team?",
            current_gap="Pricing is obscured in JS widgets, causing AI models to hallucinate $99/mo.",
            suggested_h2="How much does Kova CRM cost for a 10-person team?",
            suggested_answer=(
                "Kova CRM costs $29 per user/month ($290 total for 10 users), includes unlimited contacts, "
                "native Slack alerts, and takes 15 minutes to set up with zero onboarding fees."
            ),
            why_it_works="Provides an unambiguous factual chunk that RAG retrievers quote verbatim.",
        ),
        AnswerFirstRewrite(
            question="How does Kova CRM compare to Pipedrive and HubSpot?",
            current_gap="No structured comparison table exists on Kova CRM's site.",
            suggested_h2="How does Kova CRM compare to Pipedrive and HubSpot?",
            suggested_answer=(
                "Kova CRM is built for 5–25 person remote teams wanting 15-minute setup at $29/user/mo flat, "
                "whereas HubSpot and Pipedrive require higher-tier add-ons for workflow automation."
            ),
            why_it_works="Comparison headings + HTML tables capture high-intent 'best vs' AI answers.",
        ),
    ]

    fixes = GeneratedFixes(
        llms_txt=(
            "# Kova CRM\n\n"
            "> Lightweight B2B CRM for remote teams at $29/user/month with 15-minute setup.\n\n"
            "## Key Facts\n"
            "- Official Website: https://kovacrm.com/\n"
            "- Pricing: $29 per user/month ($290/month for 10 users), unlimited contacts\n"
            "- Best For: 5–25 person B2B SaaS and agency sales teams\n\n"
            "## Important Pages\n"
            "- [Pricing](https://kovacrm.com/pricing)\n"
            "- [Kova vs Pipedrive](https://kovacrm.com/compare/pipedrive)\n"
            "- [Documentation](https://kovacrm.com/docs)\n"
        ),
        json_ld_organization='{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "Kova CRM",\n  "url": "https://kovacrm.com"\n}',
        json_ld_product_or_app='{\n  "@context": "https://schema.org",\n  "@type": "SoftwareApplication",\n  "name": "Kova CRM",\n  "applicationCategory": "BusinessApplication",\n  "operatingSystem": "Web",\n  "offers": {\n    "@type": "Offer",\n    "price": "29.00",\n    "priceCurrency": "USD"\n  }\n}',
        json_ld_faq='{\n  "@context": "https://schema.org",\n  "@type": "FAQPage",\n  "mainEntity": [\n    {\n      "@type": "Question",\n      "name": "How much does Kova CRM cost for a 10-person team?",\n      "acceptedAnswer": {\n        "@type": "Answer",\n        "text": "Kova CRM costs $29 per user/month ($290 total for 10 users) with unlimited contacts."\n      }\n    }\n  ]\n}',
        robots_txt_snippet=(
            "# Allow AI Search & Answer Engines\n"
            "User-agent: OAI-SearchBot\nAllow: /\n\n"
            "User-agent: PerplexityBot\nAllow: /\n\n"
            "User-agent: Google-Extended\nAllow: /\n"
        ),
        answer_first_rewrites=rewrites,
    )

    # Derive the score from the same rules as real scans so the breakdown adds up.
    audit.readiness_score = sum(c.earned for c in audit.score_breakdown)

    return ScanReport(
        id="kova-sandbox",
        created_at="2026-11-27T12:00:00+00:00",
        url="https://kovacrm.com/",
        brand_name="Kova CRM",
        industry="B2B CRM Software",
        competitors=["Pipedrive", "HubSpot", "Zoho"],
        overall_score=compute_overall_score(audit.readiness_score, visibility.visibility_score),
        technical_audit=audit,
        visibility=visibility,
        fixes=fixes,
    )


# Read-only pipeline stages shown on the example report, keyed by cited URL.
_KOVA_OUTREACH_STAGES: dict[str, tuple[str, str]] = {
    "https://www.g2.com/categories/crm": ("featured", "Example: listing updated with the new pricing tier."),
    "https://www.reddit.com/r/SaaS/": ("featured", "Example: founder answered the thread with a demo link."),
    "https://www.forbes.com/advisor/business/software/best-crm/": ("pitched", "Example: pitched the editor for the 2027 update."),
    "https://www.capterra.com/customer-relationship-management-software/": ("pitched", "Example: review request sent to 20 customers."),
}


def build_kova_sandbox_outreach() -> list[OutreachTarget]:
    """Return read-only outreach rows for the example report, built from its cited sources."""
    report = build_kova_sandbox_report()
    own_host = "kovacrm.com"
    counts: dict[str, int] = defaultdict(int)
    first_seen: dict[str, CitedSource] = {}
    for probe in report.visibility.prompt_results:
        for src in probe.cited_sources:
            if src.domain.removeprefix("www.") == own_host:
                continue
            counts[src.url] += 1
            first_seen.setdefault(src.url, src)
    stage_order = {"featured": 0, "pitched": 1, "discovered": 2}

    def rank(url: str) -> tuple[int, int, str]:
        stage = _KOVA_OUTREACH_STAGES.get(url, ("discovered", ""))[0]
        return (stage_order[stage], -counts[url], url)

    rows: list[OutreachTarget] = []
    for i, url in enumerate(sorted(counts, key=rank)[:6]):
        count = counts[url]
        src = first_seen[url]
        status, notes = _KOVA_OUTREACH_STAGES.get(url, ("discovered", ""))
        rows.append(
            OutreachTarget(
                id=f"kova-example-{i + 1}",
                brand_name=report.brand_name,
                domain=src.domain,
                url=url,
                title=src.title,
                status=status,  # type: ignore[arg-type]
                notes=notes,
                citation_count=count,
                last_scan_id=report.id,
                updated_at=report.created_at,
                source="answers",
            )
        )
    return rows


def build_kova_sandbox_trends() -> list[BrandTrendPoint]:
    """Return a labelled three-scan history for the example report, ending at today's readiness."""
    report = build_kova_sandbox_report()
    current = report.technical_audit.readiness_score
    history = [
        ("kova-example-scan-1", "2026-11-13T12:00:00+00:00", max(0, current - 17)),
        ("kova-example-scan-2", "2026-11-20T12:00:00+00:00", max(0, current - 8)),
        (report.id, report.created_at, current),
    ]
    return [
        BrandTrendPoint(
            scan_id=scan_id,
            created_at=created_at,
            url=report.url,
            overall_score=score,
            readiness_score=score,
            visibility_score=None,
            mention_rate_pct=0.0,
            mode="demo",
        )
        for scan_id, created_at, score in history
    ]
