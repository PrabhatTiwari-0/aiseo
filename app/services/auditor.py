"""Deterministic Technical AI-Readiness Auditor.

Checks robots.txt AI crawler policies, SSR/raw HTML extractability,
/llms.txt presence, JSON-LD structured data, and Answer-First content structure.
"""

from __future__ import annotations

import asyncio
import ipaddress
import json
import re
import socket
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

from app.models import (
    AnswerFirstMetrics,
    AuditFinding,
    CrawlerRuleStatus,
    ExtractedSiteContext,
    LlmsTxtCheck,
    RenderCheck,
    SchemaCheck,
    ScoreComponent,
    TechnicalAuditResult,
)
from app.services.js_diff import diff_raw_vs_rendered

AI_CRAWLERS: list[tuple[str, str]] = [
    ("OAI-SearchBot", "OpenAI Search"),
    ("GPTBot", "OpenAI Training/Crawl"),
    ("PerplexityBot", "Perplexity AI"),
    ("ClaudeBot", "Anthropic Claude"),
    ("Google-Extended", "Google Gemini Grounding/AI"),
    ("Bingbot", "Microsoft / ChatGPT Search Index"),
]

RECOMMENDED_SCHEMAS = ["Organization", "FAQPage"]
PRODUCT_OR_APP_SCHEMAS = {"Product", "SoftwareApplication", "WebApplication", "LocalBusiness", "Service"}

QUESTION_PREFIX_RE = re.compile(
    r"^(what|how|why|when|where|who|which|can|does|do|is|are|should|will|how much|how many)\b",
    re.IGNORECASE,
)
PRICE_SIGNAL_RE = re.compile(
    r"(\$\s?\d+|€\s?\d+|£\s?\d+|₹\s?\d+|/\s?(mo|month|yr|year|user|seat)|pricing|free plan|free tier)",
    re.IGNORECASE,
)
# For copy we need real price information, not just the word "pricing" (often a nav link).
PRICE_FACT_RE = re.compile(
    r"(\$\s?\d+|€\s?\d+|£\s?\d+|₹\s?\d+|/\s?(mo|month|yr|year|user|seat)\b|free plan|free tier)",
    re.IGNORECASE,
)
SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")
SOCIAL_PROFILE_HOSTS = (
    "linkedin.com",
    "twitter.com",
    "x.com",
    "github.com",
    "facebook.com",
    "instagram.com",
    "youtube.com",
    "crunchbase.com",
)
# Pages that don't belong in an /llms.txt "important pages" list.
JUNK_LINK_RE = re.compile(
    r"(log ?in|sign ?in|sign ?up|register|logout|log out|account|cart|checkout|"
    r"privacy|terms|cookie|legal|careers?|jobs)",
    re.IGNORECASE,
)
SPA_MARKERS = ("__next_data__", "data-reactroot", 'id="root"', 'id="app"', "ng-version")


def parse_robots_txt(robots_text: str, bots: list[tuple[str, str]] | None = None) -> list[CrawlerRuleStatus]:
    """Evaluate root ('/') crawler access using standard User-agent specificity rules."""
    target_bots = bots or AI_CRAWLERS
    groups: dict[str, list[tuple[str, str]]] = {}
    current_agents: list[str] = []
    saw_rule_in_block = False

    for raw_line in robots_text.splitlines():
        line = raw_line.split("#", 1)[0].strip()
        if not line:
            if current_agents:
                saw_rule_in_block = True
            continue
        if ":" not in line:
            continue

        directive, value = (part.strip() for part in line.split(":", 1))
        directive = directive.lower()

        if directive == "user-agent":
            agent = value.lower()
            if saw_rule_in_block:
                current_agents = [agent]
                saw_rule_in_block = False
            else:
                current_agents.append(agent)
            groups.setdefault(agent, [])
        elif directive in ("allow", "disallow") and current_agents:
            saw_rule_in_block = True
            for agent in current_agents:
                groups.setdefault(agent, []).append((directive, value))

    return [_evaluate_bot_rules(bot, owner, groups) for bot, owner in target_bots]


def _evaluate_bot_rules(
    bot_name: str,
    owner: str,
    groups: dict[str, list[tuple[str, str]]],
) -> CrawlerRuleStatus:
    """Resolve the effective '/' policy for one bot given parsed robots.txt groups."""
    rules = groups.get(bot_name.lower())
    scope_label = bot_name
    if rules is None:
        rules = groups.get("*")
        scope_label = "*"

    if not rules:
        return CrawlerRuleStatus(
            bot_name=bot_name,
            owner=owner,
            status="unspecified",
            matched_rule="No matching rule (default allow)",
        )

    best_len = -1
    best_directive = ""
    best_path = ""
    for directive, path in rules:
        if path == "" and directive == "disallow":
            match_len, effective_dir = 0, "allow"
        elif path in ("/", "/*"):
            match_len, effective_dir = 1, directive
        else:
            continue

        if match_len > best_len or (match_len == best_len and effective_dir == "allow"):
            best_len = match_len
            best_directive = effective_dir
            best_path = f"{directive.capitalize()}: {path}"

    if best_len == -1:
        return CrawlerRuleStatus(
            bot_name=bot_name,
            owner=owner,
            status="allowed",
            matched_rule=f"User-agent: {scope_label} (root '/' not restricted)",
        )

    status = "blocked" if best_directive == "disallow" else "allowed"
    return CrawlerRuleStatus(
        bot_name=bot_name,
        owner=owner,
        status=status,
        matched_rule=f"User-agent: {scope_label} -> {best_path}",
    )


def extract_json_ld(soup: BeautifulSoup) -> SchemaCheck:
    """Extract and validate JSON-LD blocks (including @graph arrays) from HTML."""
    found_types: list[str] = []
    raw_blocks: list[dict] = []
    parse_errors = 0

    def collect_types(node: object) -> None:
        if isinstance(node, dict):
            node_type = node.get("@type")
            if isinstance(node_type, str):
                found_types.append(node_type)
            elif isinstance(node_type, list):
                found_types.extend(str(item) for item in node_type)
            if "@graph" in node:
                collect_types(node["@graph"])
        elif isinstance(node, list):
            for item in node:
                collect_types(item)

    for script in soup.find_all("script", attrs={"type": re.compile(r"application/ld\+json", re.IGNORECASE)}):
        text = (script.string or script.get_text() or "").strip()
        if not text:
            continue
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError:
            parse_errors += 1
            continue

        if isinstance(parsed, dict):
            raw_blocks.append(parsed)
        elif isinstance(parsed, list):
            raw_blocks.extend(item for item in parsed if isinstance(item, dict))
        collect_types(parsed)

    unique_types = list(dict.fromkeys(found_types))
    missing = [schema for schema in RECOMMENDED_SCHEMAS if schema not in unique_types]
    if not any(schema in PRODUCT_OR_APP_SCHEMAS for schema in unique_types):
        missing.append("Product/SoftwareApplication")

    return SchemaCheck(
        found_types=unique_types,
        block_count=len(raw_blocks),
        missing_recommended=missing,
        parse_errors=parse_errors,
        raw_blocks=raw_blocks[:6],
    )


def _extract_internal_links(soup: BeautifulSoup, base_url: str) -> list[dict[str, str]]:
    """Collect up to 12 unique same-origin links before stripping layout elements."""
    parsed_base = urlparse(base_url)
    links: list[dict[str, str]] = []
    seen: set[str] = set()
    for a_tag in soup.find_all("a", href=True):
        href = str(a_tag["href"]).strip()
        if not href or href.startswith(("#", "mailto:", "tel:", "javascript:")):
            continue
        abs_url = urljoin(base_url, href)
        if urlparse(abs_url).netloc == parsed_base.netloc and abs_url not in seen:
            label = re.sub(r"\s+", " ", a_tag.get_text(" ", strip=True))[:70]
            if label and not JUNK_LINK_RE.search(f"{label} {urlparse(abs_url).path}"):
                seen.add(abs_url)
                links.append({"title": label, "url": abs_url})
        if len(links) >= 12:
            break
    return links


def _extract_social_profiles(soup: BeautifulSoup) -> list[str]:
    """Official profile links (LinkedIn, X, GitHub, ...) for Organization sameAs."""
    profiles: list[str] = []
    for a_tag in soup.find_all("a", href=True):
        href = str(a_tag["href"]).strip()
        parsed = urlparse(href)
        host = parsed.netloc.lower().removeprefix("www.")
        if parsed.scheme not in ("http", "https") or not any(
            host == h or host.endswith(f".{h}") for h in SOCIAL_PROFILE_HOSTS
        ):
            continue
        path = parsed.path.strip("/")
        # Skip share/intent buttons and bare domains; keep profile pages.
        if not path or re.search(r"(share|intent|sharer|status/)", href, re.IGNORECASE):
            continue
        clean = f"{parsed.scheme}://{parsed.netloc}/{path}"
        if clean not in profiles:
            profiles.append(clean)
        if len(profiles) >= 6:
            break
    return profiles


def _extract_qa_pairs(question_tags: list) -> list[dict[str, str]]:
    """Pair each question heading with the text right below it (up to the next heading)."""
    pairs: list[dict[str, str]] = []
    for tag in question_tags:
        question = re.sub(r"\s+", " ", tag.get_text(" ", strip=True))
        parts: list[str] = []
        for sibling in tag.find_next_siblings():
            if sibling.name in ("h1", "h2", "h3", "h4", "h5", "h6"):
                break
            if sibling.name in ("p", "ul", "ol", "div", "table"):
                text = re.sub(r"\s+", " ", sibling.get_text(" ", strip=True))
                if text:
                    parts.append(text)
            if sum(len(p.split()) for p in parts) >= 60:
                break
        answer = " ".join(parts).strip()
        words = answer.split()
        if len(words) < 5:
            continue
        if len(words) > 90:
            answer = " ".join(words[:90]).rstrip(",;:") + "…"
        pairs.append({"question": question, "answer": answer})
        if len(pairs) >= 8:
            break
    return pairs


def analyze_html_document(
    html: str,
    base_url: str,
) -> tuple[RenderCheck, SchemaCheck, AnswerFirstMetrics, ExtractedSiteContext]:
    """Analyze raw HTML for SSR extractability, JSON-LD, Answer-First structure, and context."""
    soup = BeautifulSoup(html, "html.parser")

    meta_title = (soup.title.get_text(strip=True) if soup.title else "")[:200]
    meta_desc_tag = soup.find("meta", attrs={"name": re.compile(r"^description$", re.IGNORECASE)})
    meta_description = str(meta_desc_tag.get("content", "")).strip()[:320] if meta_desc_tag else ""
    canonical_tag = soup.find("link", attrs={"rel": re.compile(r"canonical", re.IGNORECASE)})
    canonical_url = str(canonical_tag.get("href", "")).strip() if canonical_tag else ""

    schema_check = extract_json_ld(soup)
    internal_links = _extract_internal_links(soup, base_url)
    social_profiles = _extract_social_profiles(soup)

    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()

    visible_text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True))
    word_count = len(visible_text.split())

    html_lower = html.lower()
    detected_spa_shell = any(marker in html_lower for marker in SPA_MARKERS) and word_count < 120
    ssr_extractable = word_count >= 120 and not detected_spa_shell

    h1_tags = soup.find_all("h1")
    h2_h3_tags = soup.find_all(["h2", "h3"])
    heading_texts = [
        re.sub(r"\s+", " ", tag.get_text(" ", strip=True))
        for tag in [*h1_tags, *h2_h3_tags]
        if tag.get_text(strip=True)
    ]
    h2_h3_texts = [
        re.sub(r"\s+", " ", tag.get_text(" ", strip=True))
        for tag in h2_h3_tags
        if tag.get_text(strip=True)
    ]
    question_headings = [h for h in h2_h3_texts if h.endswith("?") or QUESTION_PREFIX_RE.match(h)]
    qa_pairs = _extract_qa_pairs(
        [
            tag
            for tag in h2_h3_tags
            if (text := re.sub(r"\s+", " ", tag.get_text(" ", strip=True)))
            and (text.endswith("?") or QUESTION_PREFIX_RE.match(text))
        ]
    )
    q_ratio = round(len(question_headings) / len(h2_h3_texts), 2) if h2_h3_texts else 0.0

    paragraphs = [
        re.sub(r"\s+", " ", p.get_text(" ", strip=True))
        for p in soup.find_all("p")
    ]
    non_empty_paragraphs = [p for p in paragraphs if len(p.split()) >= 5]
    avg_p_words = (
        round(sum(len(p.split()) for p in non_empty_paragraphs) / len(non_empty_paragraphs), 1)
        if non_empty_paragraphs
        else 0.0
    )

    price_chunks = [*non_empty_paragraphs, visible_text[:2000]]
    # The meta description often carries the headline price; use it for copy, not scoring.
    price_snippets = _extract_price_snippets([meta_description, *price_chunks])
    # Scoring keeps its original meaning (any pricing signal anywhere), independent of
    # which snippets are clean enough for generated copy.
    has_pricing_signals = any(PRICE_SIGNAL_RE.search(chunk) for chunk in price_chunks)

    answer_first = AnswerFirstMetrics(
        word_count=word_count,
        h1_count=len(h1_tags),
        h2_h3_count=len(h2_h3_texts),
        question_headings=question_headings[:10],
        question_heading_ratio=q_ratio,
        table_count=len(soup.find_all("table")),
        list_count=len(soup.find_all(["ul", "ol"])),
        avg_paragraph_words=avg_p_words,
        has_pricing_signals=has_pricing_signals,
    )
    render_check = RenderCheck(
        final_url=base_url,
        ssr_extractable=ssr_extractable,
        detected_spa_shell=detected_spa_shell,
        meta_title=meta_title,
        meta_description=meta_description,
        canonical_url=canonical_url,
    )
    context = ExtractedSiteContext(
        title=meta_title,
        description=meta_description,
        headings=heading_texts[:15],
        key_paragraphs=non_empty_paragraphs[:8],
        internal_links=internal_links,
        price_snippets=price_snippets,
        social_profiles=social_profiles,
        qa_pairs=qa_pairs,
    )
    return render_check, schema_check, answer_first, context


def _extract_price_snippets(chunks: list[str]) -> list[str]:
    """Whole sentences that mention pricing (never cut mid-word), deduplicated."""
    snippets: list[str] = []
    for chunk in chunks:
        for sentence in SENTENCE_SPLIT_RE.split(chunk):
            sentence = sentence.strip()
            match = PRICE_FACT_RE.search(sentence)
            # Nav fragments like "Log in Pricing Docs" aren't usable copy.
            if not sentence or not match or len(sentence.split()) < 6:
                continue
            if len(sentence) > 220:
                # Very long run-on text: keep whole words around the match.
                start = max(0, match.start() - 80)
                end = min(len(sentence), match.end() + 120)
                window = sentence[start:end]
                if start > 0:
                    window = window.split(" ", 1)[-1]
                if end < len(sentence):
                    window = window.rsplit(" ", 1)[0]
                sentence = ("…" if start > 0 else "") + window.strip() + ("…" if end < len(sentence) else "")
            if any(sentence in s or s in sentence for s in snippets):
                continue
            snippets.append(sentence)
            if len(snippets) >= 4:
                return snippets
    return snippets


def _answer_first_points(answer_first: AnswerFirstMetrics) -> tuple[int, int, int]:
    """Points for question headings (8), tables/lists (6), and pricing/concise copy (6)."""
    if answer_first.question_heading_ratio >= 0.25:
        headings = 8
    elif answer_first.question_headings:
        headings = 4
    else:
        headings = 0

    if answer_first.table_count > 0 or answer_first.list_count >= 2:
        structure = 6
    elif answer_first.list_count == 1:
        structure = 3
    else:
        structure = 0

    if answer_first.has_pricing_signals and 10 <= answer_first.avg_paragraph_words <= 65:
        facts = 6
    elif answer_first.has_pricing_signals or (0 < answer_first.avg_paragraph_words <= 80):
        facts = 3
    else:
        facts = 0
    return headings, structure, facts


def readiness_components(
    render_check: RenderCheck,
    crawler_statuses: list[CrawlerRuleStatus],
    llms_txt: LlmsTxtCheck,
    schema_check: SchemaCheck,
    answer_first: AnswerFirstMetrics,
) -> list[ScoreComponent]:
    """Points earned per readiness area (max 20/25/20/15/20 = 100), in display order."""
    words = answer_first.word_count

    # AI bot access (20)
    blocked = [c.bot_name for c in crawler_statuses if c.status == "blocked"]
    if not blocked:
        crawlers = ScoreComponent(
            category="crawlers", label="AI bots allowed in", earned=20, max_points=20,
            summary="No AI search crawlers are blocked in robots.txt.",
        )
    else:
        crawlers = ScoreComponent(
            category="crawlers", label="AI bots allowed in",
            earned=max(0, round(20 * (1 - len(blocked) / max(len(crawler_statuses), 1)))),
            max_points=20,
            summary=f"{len(blocked)} of {len(crawler_statuses)} AI crawlers blocked: {', '.join(blocked)}.",
        )

    # Rendering (25)
    if render_check.fetch_error:
        rendering = ScoreComponent(
            category="rendering", label="Readable without JavaScript", earned=0, max_points=25,
            summary="The page could not be fetched, so nothing was readable.",
        )
    elif render_check.ssr_extractable:
        rendering = ScoreComponent(
            category="rendering", label="Readable without JavaScript", earned=25, max_points=25,
            summary=f"{words} words are readable in the raw HTML.",
        )
    else:
        rendering = ScoreComponent(
            category="rendering", label="Readable without JavaScript",
            earned=8 if words > 40 else 0, max_points=25,
            summary=f"Only {words} words are readable without running JavaScript.",
        )

    # Structured data (20)
    if not schema_check.missing_recommended and schema_check.block_count > 0:
        schema = ScoreComponent(
            category="schema", label="Structured data (JSON-LD)", earned=20, max_points=20,
            summary=f"Found {', '.join(schema_check.found_types)}.",
        )
    elif schema_check.block_count > 0:
        schema = ScoreComponent(
            category="schema", label="Structured data (JSON-LD)", earned=10, max_points=20,
            summary=f"Missing {', '.join(schema_check.missing_recommended)}.",
        )
    else:
        schema = ScoreComponent(
            category="schema", label="Structured data (JSON-LD)", earned=0, max_points=20,
            summary="No JSON-LD structured data found.",
        )

    # /llms.txt (15)
    if llms_txt.exists and llms_txt.has_links:
        llms = ScoreComponent(
            category="llms_txt", label="/llms.txt guide for AI", earned=15, max_points=15,
            summary=f"Live with {llms_txt.line_count} lines and links.",
        )
    elif llms_txt.exists:
        llms = ScoreComponent(
            category="llms_txt", label="/llms.txt guide for AI", earned=8, max_points=15,
            summary="Exists but has no Markdown links to key pages.",
        )
    else:
        llms = ScoreComponent(
            category="llms_txt", label="/llms.txt guide for AI", earned=0, max_points=15,
            summary="No /llms.txt at the domain root.",
        )

    # Answer-ready content (20)
    headings, structure, facts = _answer_first_points(answer_first)
    gaps = []
    if headings < 8:
        gaps.append("few question-style headings")
    if structure < 6:
        gaps.append("no comparison tables or lists")
    if facts < 6:
        gaps.append("pricing or concise answers missing")
    content = ScoreComponent(
        category="content", label="Answer-ready page content",
        earned=headings + structure + facts, max_points=20,
        summary=(
            ("Gaps: " + "; ".join(gaps) + ".")
            if gaps
            else "Question headings, tables or lists, and pricing are all present."
        ),
    )

    return [crawlers, rendering, schema, llms, content]


def score_technical_readiness(
    render_check: RenderCheck,
    crawler_statuses: list[CrawlerRuleStatus],
    llms_txt: LlmsTxtCheck,
    schema_check: SchemaCheck,
    answer_first: AnswerFirstMetrics,
) -> tuple[int, list[AuditFinding]]:
    """Compute a 0-100 AI-Readiness score and itemized AuditFinding list.

    The score is the sum of `readiness_components`, so the per-area breakdown shown to
    users always adds up to the headline number.
    """
    score = sum(
        c.earned
        for c in readiness_components(
            render_check=render_check,
            crawler_statuses=crawler_statuses,
            llms_txt=llms_txt,
            schema_check=schema_check,
            answer_first=answer_first,
        )
    )
    findings: list[AuditFinding] = []

    # 1. Rendering & Crawlability (25 pts)
    if render_check.fetch_error:
        findings.append(
            AuditFinding(
                category="rendering",
                severity="critical",
                title="Target URL could not be fetched",
                detail=render_check.fetch_error,
                recommendation="Verify the URL is publicly accessible over HTTPS and returns HTTP 200.",
            )
        )
    elif render_check.ssr_extractable:
        findings.append(
            AuditFinding(
                category="rendering",
                severity="pass",
                title="Content is extractable from raw HTML (SSR/SSG)",
                detail=f"Extracted {answer_first.word_count} visible words without executing client-side JS.",
                recommendation="Keep core product, pricing, and FAQ copy server-rendered.",
            )
        )
    else:
        findings.append(
            AuditFinding(
                category="rendering",
                severity="critical",
                title="Low raw HTML content / possible JS-rendering trap",
                detail=(
                    f"Only {answer_first.word_count} visible words in raw HTML"
                    + (" and SPA shell markers detected." if render_check.detected_spa_shell else ".")
                ),
                recommendation="Use SSR or static pre-rendering for landing, pricing, and comparison pages.",
            )
        )

    # 1b. Optional Headless JS-vs-Raw-HTML Diff
    js_diff = render_check.js_diff
    if js_diff.checked and (js_diff.hidden_pct >= 40.0 or js_diff.pricing_hidden_in_js):
        findings.append(
            AuditFinding(
                category="rendering",
                severity="critical" if js_diff.pricing_hidden_in_js else "warning",
                title="Significant content hidden behind client-side JavaScript",
                detail=(
                    f"Rendered browser DOM has {js_diff.rendered_word_count} words vs "
                    f"{js_diff.raw_word_count} in raw HTML ({js_diff.hidden_pct}% hidden)."
                    + (" Pricing copy appears only after JS execution." if js_diff.pricing_hidden_in_js else "")
                ),
                recommendation="Pre-render or server-render hidden tabs, pricing tables, and feature sections.",
            )
        )

    # 2. AI Bot Policies (20 pts)
    blocked_bots = [c.bot_name for c in crawler_statuses if c.status == "blocked"]
    if not blocked_bots:
        findings.append(
            AuditFinding(
                category="crawlers",
                severity="pass",
                title="No key AI search crawlers blocked in robots.txt",
                detail="OAI-SearchBot, PerplexityBot, Google-Extended, and Bingbot are not blocked at '/'.",
                recommendation="Explicitly allow OAI-SearchBot and PerplexityBot in robots.txt for clarity.",
            )
        )
    else:
        findings.append(
            AuditFinding(
                category="crawlers",
                severity="critical",
                title=f"{len(blocked_bots)} AI crawler(s) blocked in robots.txt",
                detail=f"Blocked bots: {', '.join(blocked_bots)}.",
                recommendation="Unblock OAI-SearchBot, PerplexityBot, Bingbot, and Google-Extended on public pages.",
            )
        )

    # 3. JSON-LD Structured Data (20 pts)
    if not schema_check.missing_recommended and schema_check.block_count > 0:
        findings.append(
            AuditFinding(
                category="schema",
                severity="pass",
                title="Strong JSON-LD structured data coverage",
                detail=f"Detected schemas: {', '.join(schema_check.found_types)}.",
                recommendation="Keep pricing, author credentials, and sameAs links synchronized across profiles.",
            )
        )
    elif schema_check.block_count > 0:
        findings.append(
            AuditFinding(
                category="schema",
                severity="warning",
                title="Partial JSON-LD schema coverage",
                detail=(
                    f"Found: {', '.join(schema_check.found_types) or 'none'}. "
                    f"Missing recommended: {', '.join(schema_check.missing_recommended)}."
                ),
                recommendation="Add the generated Organization, Product/SoftwareApplication, and FAQPage JSON-LD blocks.",
            )
        )
    else:
        findings.append(
            AuditFinding(
                category="schema",
                severity="critical",
                title="No valid JSON-LD structured data found",
                detail="Pages lack machine-readable entity and FAQ markup for LLM verification.",
                recommendation="Embed the generated JSON-LD snippets inside your <head> tag.",
            )
        )

    # 4. /llms.txt Readiness (15 pts)
    if llms_txt.exists and llms_txt.has_links:
        findings.append(
            AuditFinding(
                category="llms_txt",
                severity="pass",
                title="/llms.txt is live and structured",
                detail=f"Found {llms_txt.line_count} lines at {llms_txt.url}.",
                recommendation="Keep /llms.txt updated whenever pricing, features, or docs URLs change.",
            )
        )
    elif llms_txt.exists:
        findings.append(
            AuditFinding(
                category="llms_txt",
                severity="warning",
                title="/llms.txt exists but lacks curated markdown links",
                detail=f"Found at {llms_txt.url}, but missing structured section links.",
                recommendation="Update /llms.txt with an H1 summary, pricing facts, and canonical markdown links.",
            )
        )
    else:
        findings.append(
            AuditFinding(
                category="llms_txt",
                severity="warning",
                title="Missing /llms.txt file",
                detail=f"No file returned HTTP 200 at {llms_txt.url}.",
                recommendation="Publish the generated /llms.txt at your domain root for fast AI agent ingestion.",
            )
        )

    # 5. Answer-First Content Structure (20 pts)
    af_points = sum(_answer_first_points(answer_first))
    findings.append(
        AuditFinding(
            category="content",
            severity="pass" if af_points >= 15 else "warning",
            title=(
                "Content is well-structured for RAG passage extraction"
                if af_points >= 15
                else "Content lacks Answer-First Q&A and structured comparison blocks"
            ),
            detail=(
                f"Question-style H2/H3 ratio is {int(answer_first.question_heading_ratio * 100)}%, "
                f"tables: {answer_first.table_count}, lists: {answer_first.list_count}, "
                f"pricing signals: {'yes' if answer_first.has_pricing_signals else 'no'}."
            ),
            recommendation=(
                "Continue adding concise 40–60 word direct answers under H2/H3 buyer questions."
                if af_points >= 15
                else "Convert vague subheadings into explicit buyer questions with direct answers and tables."
            ),
        )
    )

    return max(0, min(100, score)), findings


def validate_public_url(url: str) -> None:
    """Reject non-HTTP(S) schemes and private, loopback, or link-local SSRF targets."""
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("URL must use http or https with a valid hostname.")

    host = parsed.hostname.lower().rstrip(".")
    if host == "localhost" or host.endswith((".local", ".internal", ".localhost")):
        raise ValueError("Target URL must be a public internet host.")

    # Direct IP literal check
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved or ip.is_unspecified:
            raise ValueError("Target URL must resolve to a public internet address.")
        return
    except ValueError as exc:
        if "public internet" in str(exc):
            raise

    # DNS resolution check (if DNS is reachable)
    try:
        infos = socket.getaddrinfo(host, None, proto=socket.IPPROTO_TCP)
    except OSError:
        return
    for info in infos:
        addr = info[4][0]
        try:
            ip = ipaddress.ip_address(addr)
        except ValueError:
            continue
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved or ip.is_unspecified:
            raise ValueError("Target URL must resolve to a public internet address.")


async def audit_website(
    url: str,
    timeout_seconds: float = 12.0,
    check_js_diff: bool = False,
    js_diff_timeout_seconds: float = 15.0,
) -> TechnicalAuditResult:
    """Fetch homepage, robots.txt, and llms.txt concurrently and produce a TechnicalAuditResult."""
    validate_public_url(url)
    parsed = urlparse(url)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    robots_url = f"{origin}/robots.txt"
    llms_url = f"{origin}/llms.txt"

    headers = {
        "User-Agent": "AISEO-Auditor/0.1 (+https://github.com/aiseo-audit)",
        "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
    }

    async with httpx.AsyncClient(timeout=timeout_seconds, follow_redirects=True, headers=headers) as client:
        async def safe_get(target: str) -> tuple[httpx.Response | None, str | None]:
            try:
                return await client.get(target), None
            except httpx.HTTPError as exc:
                return None, f"{type(exc).__name__}: {exc}"

        (page_resp, page_err), (robots_resp, _), (llms_resp, _) = await asyncio.gather(
            safe_get(url),
            safe_get(robots_url),
            safe_get(llms_url),
        )

    if page_resp is not None and page_resp.status_code < 400:
        render_check, schema_check, answer_first, context = analyze_html_document(
            page_resp.text, str(page_resp.url)
        )
        render_check.status_code = page_resp.status_code
        if check_js_diff:
            render_check.js_diff = await diff_raw_vs_rendered(
                url=render_check.final_url,
                raw_word_count=answer_first.word_count,
                raw_has_pricing=answer_first.has_pricing_signals,
                timeout_seconds=js_diff_timeout_seconds,
            )
    else:
        err_msg = page_err or f"HTTP {page_resp.status_code if page_resp else 'unknown'} returned for {url}"
        render_check = RenderCheck(
            status_code=page_resp.status_code if page_resp else None,
            final_url=url,
            fetch_error=err_msg,
        )
        schema_check = SchemaCheck(missing_recommended=[*RECOMMENDED_SCHEMAS, "Product/SoftwareApplication"])
        answer_first = AnswerFirstMetrics()
        context = ExtractedSiteContext()

    robots_text = robots_resp.text if (robots_resp is not None and robots_resp.status_code == 200) else ""
    crawler_statuses = parse_robots_txt(robots_text)

    if llms_resp is not None and llms_resp.status_code == 200 and "<html" not in llms_resp.text[:300].lower():
        llms_text = llms_resp.text.strip()
        lines = [ln for ln in llms_text.splitlines() if ln.strip()]
        llms_check = LlmsTxtCheck(
            exists=True,
            url=llms_url,
            line_count=len(lines),
            has_h1=any(ln.lstrip().startswith("# ") for ln in lines),
            has_links=bool(re.search(r"\[.+?\]\(https?://", llms_text)),
            preview="\n".join(lines[:12]),
        )
    else:
        llms_check = LlmsTxtCheck(exists=False, url=llms_url)

    score, findings = score_technical_readiness(
        render_check=render_check,
        crawler_statuses=crawler_statuses,
        llms_txt=llms_check,
        schema_check=schema_check,
        answer_first=answer_first,
    )

    return TechnicalAuditResult(
        readiness_score=score,
        render_check=render_check,
        crawler_statuses=crawler_statuses,
        llms_txt=llms_check,
        schema_check=schema_check,
        answer_first=answer_first,
        findings=findings,
        extracted_context=context,
    )
