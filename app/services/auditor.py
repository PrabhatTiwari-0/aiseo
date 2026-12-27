"""Deterministic Technical AI-Readiness Auditor.

Checks robots.txt AI crawler policies, SSR/raw HTML extractability,
/llms.txt presence, JSON-LD structured data, and Answer-First content structure.
"""

from __future__ import annotations

import asyncio
from collections.abc import Sequence
import ipaddress
import json
import re
import socket
import zlib
from typing import Literal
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
    SitemapCheck,
    TechnicalAuditResult,
)
from app.services.page_checks import inspect_page
from app.services.js_diff import diff_raw_vs_rendered

AI_SEARCH_CRAWLERS: list[tuple[str, str]] = [
    ("Googlebot", "Google · Search & AI Overviews"),
    ("Bingbot", "Microsoft · Bing, Copilot & ChatGPT index"),
    ("OAI-SearchBot", "OpenAI · search results"),
    ("ChatGPT-User", "OpenAI · live user browsing"),
    ("PerplexityBot", "Perplexity · search index"),
    ("Perplexity-User", "Perplexity · live user fetch"),
    ("Claude-SearchBot", "Anthropic · search results"),
    ("Claude-User", "Anthropic · live user fetch"),
]

AI_TRAINING_CRAWLERS: list[tuple[str, str]] = [
    ("GPTBot", "OpenAI · model training"),
    ("ClaudeBot", "Anthropic · model training"),
    ("Google-Extended", "Google · Gemini model training"),
    ("Applebot-Extended", "Apple · Apple Intelligence training"),
    ("CCBot", "Common Crawl · open training corpus"),
]

AI_CRAWLERS: list[tuple[str, str]] = [*AI_SEARCH_CRAWLERS, *AI_TRAINING_CRAWLERS]
_TRAINING_BOT_NAMES = {name.lower() for name, _ in AI_TRAINING_CRAWLERS}

KEY_CRAWL_PATHS: tuple[str, ...] = (
    "/pricing",
    "/blog",
    "/docs",
    "/product",
    "/products",
    "/features",
    "/faq",
    "/about",
)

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


def _robots_pattern_matches(pattern: str, path: str) -> bool:
    """Match a robots.txt Allow/Disallow pattern against a URL path per RFC 9309."""
    if not pattern:
        return False
    anchored_end = pattern.endswith("$")
    raw = pattern[:-1] if anchored_end else pattern
    regex = "^" + "".join(".*" if ch == "*" else re.escape(ch) for ch in raw) + ("$" if anchored_end else "")
    return re.match(regex, path) is not None


def _match_best_rule(rules: list[tuple[str, str]], path: str) -> tuple[str, str]:
    """Return (effective_directive, matched_rule_text) using longest-match + Allow tie-break."""
    best_len = -1
    best_dir = ""
    best_rule = ""
    for directive, pattern in rules:
        if directive == "disallow" and pattern == "":
            match_len, eff = 0, "allow"
        elif _robots_pattern_matches(pattern, path):
            match_len, eff = len(pattern), directive
        else:
            continue
        if match_len > best_len or (match_len == best_len and eff == "allow"):
            best_len = match_len
            best_dir = eff
            best_rule = f"{directive.capitalize()}: {pattern}"
    return (best_dir, best_rule) if best_len >= 0 else ("none", "")


def parse_robots_txt(
    robots_text: str,
    bots: list[tuple[str, str]] | None = None,
    key_paths: Sequence[str] | None = None,
) -> list[CrawlerRuleStatus]:
    """Evaluate root ('/') and key page crawler access using RFC 9309 specificity rules."""
    target_bots = bots or AI_CRAWLERS
    check_paths: list[str] = list(KEY_CRAWL_PATHS)
    for extra in key_paths or ():
        clean_path = urlparse(extra).path or "/"
        if any(clean_path.startswith(prefix) for prefix in KEY_CRAWL_PATHS) and clean_path not in check_paths:
            check_paths.append(clean_path)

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

    return [_evaluate_bot_rules(bot, owner, groups, check_paths) for bot, owner in target_bots]


def _evaluate_bot_rules(
    bot_name: str,
    owner: str,
    groups: dict[str, list[tuple[str, str]]],
    key_paths: Sequence[str] = KEY_CRAWL_PATHS,
) -> CrawlerRuleStatus:
    """Resolve '/' and key-path policies for one bot given parsed robots.txt groups."""
    purpose: Literal["search", "training"] = "training" if bot_name.lower() in _TRAINING_BOT_NAMES else "search"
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
            purpose=purpose,
        )

    best_dir, best_rule = _match_best_rule(rules, "/")
    if best_dir == "none":
        status: Literal["allowed", "blocked", "unspecified"] = "allowed"
        matched_text = f"User-agent: {scope_label} (root '/' not restricted)"
    elif best_dir == "disallow":
        status = "blocked"
        matched_text = f"User-agent: {scope_label} -> {best_rule}"
    else:
        status = "allowed"
        matched_text = f"User-agent: {scope_label} -> {best_rule}"

    blocked_paths: list[str] = []
    if purpose == "search" and status != "blocked":
        for path in key_paths:
            path_dir, _ = _match_best_rule(rules, path)
            if path_dir == "disallow":
                blocked_paths.append(path)

    return CrawlerRuleStatus(
        bot_name=bot_name,
        owner=owner,
        status=status,
        matched_rule=matched_text,
        purpose=purpose,
        blocked_paths=blocked_paths,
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

    page_checks = inspect_page(soup) if soup.find(True) else []
    schema_check = extract_json_ld(soup)
    internal_links = _extract_internal_links(soup, base_url)
    social_profiles = _extract_social_profiles(soup)

    for tag in soup(["head", "script", "style", "noscript", "svg", "template"]):
        tag.decompose()

    visible_text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True))
    word_count = len(visible_text.split())

    # Text length is evidence of content depth, not of client-side rendering.
    shell_text = not visible_text or bool(re.fullmatch(
        r"(?:loading|please wait|(?:please )?enable javascript(?: to .*?)?|you need to enable javascript.*)[. …!]*",
        visible_text, re.IGNORECASE,
    ))
    detected_spa_shell = shell_text and any(marker in html.lower() for marker in SPA_MARKERS)
    ssr_extractable = bool(visible_text) and not detected_spa_shell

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

    stat_re = re.compile(r"(?:[$€£₹]\s?\d+|\b\d+(?:[.,]\d+)?%|\b\d{2,}(?:,\d{3})*(?:\.\d+)?\+?)")
    quote_blocks = [b for b in soup.find_all(["blockquote", "q"]) if len(b.get_text(" ", strip=True).split()) >= 4]
    quotable_fact_count = sum(len(stat_re.findall(p)) for p in non_empty_paragraphs) + len(quote_blocks)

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
        quotable_fact_count=quotable_fact_count,
    )
    render_check = RenderCheck(
        final_url=base_url,
        ssr_extractable=ssr_extractable,
        detected_spa_shell=detected_spa_shell,
        page_checks=page_checks,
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
            has_currency = bool(re.search(r"[$€£₹]\s?\d", sentence))
            # Nav fragments like "Log in Pricing Docs" aren't usable copy unless carrying a real currency price.
            if not sentence or not match or (not has_currency and len(sentence.split()) < 6):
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


def _missing_content_signals(answer_first: AnswerFirstMetrics) -> list[str]:
    """Content checks that fall short of full points (same rules as the workspace checklist)."""
    avg = answer_first.avg_paragraph_words
    checks = [
        ("question-style headings", answer_first.question_heading_ratio >= 0.25),
        ("tables or lists", answer_first.table_count > 0 or answer_first.list_count >= 2),
        ("pricing in the HTML", answer_first.has_pricing_signals),
        ("short direct answers", 10 <= avg <= 65),
        ("quotable facts", answer_first.quotable_fact_count >= 2),
    ]
    return [name for name, ok in checks if not ok]


def _answer_first_points(answer_first: AnswerFirstMetrics) -> tuple[int, int, int, int]:
    """Points for question headings (10), tables/lists (8), pricing/concise copy (8), and quotable facts (4)."""
    if answer_first.question_heading_ratio >= 0.25:
        headings = 10
    elif answer_first.question_headings:
        headings = 5
    else:
        headings = 0

    if answer_first.table_count > 0 or answer_first.list_count >= 2:
        structure = 8
    elif answer_first.list_count == 1:
        structure = 4
    else:
        structure = 0

    if answer_first.has_pricing_signals and 10 <= answer_first.avg_paragraph_words <= 65:
        facts = 8
    elif answer_first.has_pricing_signals or (0 < answer_first.avg_paragraph_words <= 80):
        facts = 4
    else:
        facts = 0

    if answer_first.quotable_fact_count >= 2:
        quotable = 4
    elif answer_first.quotable_fact_count == 1:
        quotable = 2
    else:
        quotable = 0

    return headings, structure, facts, quotable


def _render_gap(check: RenderCheck) -> bool:
    diff = check.js_diff
    return diff.checked and (diff.hidden_pct >= 40 or diff.pricing_hidden_in_js)


def readiness_components(
    render_check: RenderCheck,
    crawler_statuses: list[CrawlerRuleStatus],
    llms_txt: LlmsTxtCheck,
    schema_check: SchemaCheck,
    answer_first: AnswerFirstMetrics,
) -> list[ScoreComponent]:
    """Points earned per readiness area (max 20/25/20/5/30 = 100), in display order."""
    words = answer_first.word_count

    # AI search bot access (20) — weighted by real discovery impact; training bots cost 0 pts
    bot_weights: dict[str, int] = {
        "Googlebot": 6,
        "Bingbot": 4,
        "OAI-SearchBot": 3,
        "PerplexityBot": 2,
        "Claude-SearchBot": 2,
        "ChatGPT-User": 1,
        "Perplexity-User": 1,
        "Claude-User": 1,
    }
    search_bots = [c for c in crawler_statuses if c.purpose == "search"] or list(crawler_statuses)
    blocked = [c.bot_name for c in search_bots if c.status == "blocked"]
    path_blocked = [c for c in search_bots if c.status != "blocked" and c.blocked_paths]
    if not blocked and not path_blocked:
        crawlers = ScoreComponent(
            category="crawlers", label="AI search bots allowed in", earned=20, max_points=20,
            summary="AI search crawlers can access your homepage and key pages.",
        )
    else:
        total_weight = sum(bot_weights.get(c.bot_name, 1) for c in search_bots)
        allowed_weight = sum(bot_weights.get(c.bot_name, 1) for c in search_bots if c.status != "blocked")
        earned_crawlers = round(20 * allowed_weight / max(total_weight, 1))
        if path_blocked:
            earned_crawlers = max(0, earned_crawlers - 5)
        if any(b in {"Googlebot", "Bingbot"} for b in blocked):
            earned_crawlers = min(earned_crawlers, 10)
        if blocked and path_blocked:
            summary = f"Blocked on '/': {', '.join(blocked)}; key subpaths restricted."
        elif blocked:
            summary = f"{len(blocked)} of {len(search_bots)} AI search {'bot' if len(blocked) == 1 else 'bots'} blocked: {', '.join(blocked)}."
        else:
            sample = path_blocked[0]
            summary = f"{sample.bot_name} blocked on {', '.join(sample.blocked_paths[:2])}."
        crawlers = ScoreComponent(
            category="crawlers", label="AI search bots allowed in",
            earned=earned_crawlers, max_points=20, summary=summary,
        )

    # Rendering (25)
    if render_check.fetch_error:
        rendering = ScoreComponent(
            category="rendering", label="Readable without JavaScript", earned=0, max_points=25,
            summary="The page could not be fetched, so nothing was readable.",
        )
    elif _render_gap(render_check):
        diff = render_check.js_diff
        # Credit visible text proportionally, retaining a penalty for hidden pricing.
        visible = max(0.0, min(1.0, 1 - diff.hidden_pct / 100))
        rendering = ScoreComponent(
            category="rendering", label="Readable without JavaScript",
            earned=min(20 if diff.pricing_hidden_in_js else 25, round(25 * visible)) if render_check.ssr_extractable else 0,
            max_points=25,
            summary=f"{diff.raw_word_count} words in HTML, {diff.rendered_word_count} after rendering."
                    + (" Pricing appears only after rendering." if diff.pricing_hidden_in_js else ""),
        )
    elif render_check.ssr_extractable:
        rendering = ScoreComponent(
            category="rendering", label="Readable without JavaScript", earned=25, max_points=25,
            summary=f"{words} words are readable in the raw HTML.",
        )
    else:
        rendering = ScoreComponent(
            category="rendering", label="Readable without JavaScript",
            earned=0, max_points=25,
            summary="Only a loading screen was found." if render_check.detected_spa_shell else "No readable body text was found.",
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

    # /llms.txt (5)
    if llms_txt.exists and llms_txt.has_links:
        llms = ScoreComponent(
            category="llms_txt", label="/llms.txt guide for AI", earned=5, max_points=5,
            summary=f"Live with {llms_txt.line_count} lines and links.",
        )
    elif llms_txt.exists:
        llms = ScoreComponent(
            category="llms_txt", label="/llms.txt guide for AI", earned=3, max_points=5,
            summary="Exists but has no Markdown links to key pages.",
        )
    else:
        llms = ScoreComponent(
            category="llms_txt", label="/llms.txt guide for AI", earned=0, max_points=5,
            summary="No /llms.txt at the domain root (optional for agents).",
        )

    # Answer-ready content (30)
    headings, structure, facts, quotable = _answer_first_points(answer_first)
    gaps = []
    if headings < 10:
        gaps.append("few question-style headings")
    if structure < 8:
        gaps.append("no comparison tables or lists")
    if facts < 8:
        gaps.append("pricing or concise answers missing")
    if quotable < 4:
        gaps.append("few quotable stats or citations")
    content = ScoreComponent(
        category="content", label="Answer-ready page content",
        earned=headings + structure + facts + quotable, max_points=30,
        summary=(
            ("Gaps: " + "; ".join(gaps) + ".")
            if gaps
            else "Question headings, tables or lists, pricing, and quotable facts are present."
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
                title="We couldn't load this page",
                detail=render_check.fetch_error,
                recommendation="Check the URL opens publicly over HTTPS and returns a normal page (HTTP 200).",
            )
        )
    elif _render_gap(render_check):
        diff = render_check.js_diff
        findings.append(AuditFinding(
            category="rendering", severity="critical" if diff.pricing_hidden_in_js else "warning",
            title="Some content appears only after rendering",
            detail=f"The HTML contains {diff.raw_word_count} words. A browser shows {diff.rendered_word_count}."
                   + (" Pricing only appears after rendering." if diff.pricing_hidden_in_js else ""),
            recommendation="Include important content in the HTML sent by your server.",
        ))
    elif render_check.ssr_extractable:
        findings.append(AuditFinding(
            category="rendering", severity="pass", title="Readable text is present in the HTML",
            detail=f"We found {answer_first.word_count} words without running JavaScript.",
            recommendation="Keep important text in the HTML.",
        ))
    else:
        findings.append(AuditFinding(
            category="rendering", severity="warning",
            title="Only a loading screen was found" if render_check.detected_spa_shell else "No readable body text found",
            detail="The downloaded HTML did not contain usable page text.",
            recommendation="Check the page source and include important text in the initial HTML.",
        ))

    # 2. AI Search Bot Policies (20 pts)
    search_bots = [c for c in crawler_statuses if c.purpose == "search"] or list(crawler_statuses)
    blocked_search = [c.bot_name for c in search_bots if c.status == "blocked"]
    path_blocked = [c for c in search_bots if c.status != "blocked" and c.blocked_paths]
    blocked_training = [c.bot_name for c in crawler_statuses if c.purpose == "training" and c.status == "blocked"]

    if blocked_search:
        critical_search = [b for b in blocked_search if b in {"Googlebot", "Bingbot"}]
        bot_word = "bot" if len(blocked_search) == 1 else "bots"
        findings.append(
            AuditFinding(
                category="crawlers",
                severity="critical",
                title=f"{len(blocked_search)} AI search {bot_word} blocked in robots.txt",
                detail=(
                    f"Blocked: {', '.join(blocked_search)}."
                    + (
                        f" {' and '.join(critical_search)} can't index the site, so it won't appear in"
                        " search results or the AI answers built on them."
                        if critical_search
                        else ""
                    )
                ),
                recommendation="Allow Googlebot, Bingbot, OAI-SearchBot, PerplexityBot and Claude-SearchBot on public pages.",
            )
        )
    elif path_blocked:
        samples = " ".join(
            f"{c.bot_name} can't read {', '.join(c.blocked_paths)}."
            for c in path_blocked[:3]
        )
        findings.append(
            AuditFinding(
                category="crawlers",
                severity="warning",
                title="Key pages are blocked for AI search bots",
                detail=samples,
                recommendation="Allow AI search bots on /pricing, /docs, /blog and /faq.",
            )
        )
    elif blocked_training:
        findings.append(
            AuditFinding(
                category="crawlers",
                severity="pass",
                title="AI search bots allowed (training bots blocked)",
                detail=(
                    f"Blocked training bots: {', '.join(blocked_training)}. "
                    "That doesn't affect AI search answers."
                ),
                recommendation="Keep search bots allowed. Blocking training bots is fine.",
            )
        )
    else:
        findings.append(
            AuditFinding(
                category="crawlers",
                severity="pass",
                title="No AI search bots blocked",
                detail="Googlebot, Bingbot, OAI-SearchBot, PerplexityBot and Claude-SearchBot can read the homepage and key pages.",
                recommendation="Optional: allow these bots by name in robots.txt.",
            )
        )

    # 3. JSON-LD Structured Data (20 pts)
    if not schema_check.missing_recommended and schema_check.block_count > 0:
        findings.append(
            AuditFinding(
                category="schema",
                severity="pass",
                title="Structured data covers the key types",
                detail=f"Found: {', '.join(schema_check.found_types)}.",
                recommendation="Keep prices, ratings and profile links (sameAs) up to date.",
            )
        )
    elif schema_check.block_count > 0:
        findings.append(
            AuditFinding(
                category="schema",
                severity="warning",
                title="Some structured data is missing",
                detail=(
                    f"Found: {', '.join(schema_check.found_types) or 'none'}. "
                    f"Missing: {', '.join(schema_check.missing_recommended)}."
                ),
                recommendation="Add the generated Organization, Product/SoftwareApplication and FAQPage blocks.",
            )
        )
    else:
        findings.append(
            AuditFinding(
                category="schema",
                severity="critical",
                title="No structured data (JSON-LD) found",
                detail="AI engines can't confirm your company, product or FAQs from machine-readable data.",
                recommendation="Paste the generated JSON-LD snippets into your page's <head>.",
            )
        )

    # 4. /llms.txt Readiness (5 pts)
    if llms_txt.exists and llms_txt.has_links:
        findings.append(
            AuditFinding(
                category="llms_txt",
                severity="pass",
                title="/llms.txt is live with links",
                detail=f"{llms_txt.line_count} lines at {llms_txt.url}.",
                recommendation="Update it when pricing, features or docs pages change.",
            )
        )
    elif llms_txt.exists:
        findings.append(
            AuditFinding(
                category="llms_txt",
                severity="warning",
                title="/llms.txt has no links",
                detail=f"Found at {llms_txt.url}, but it doesn't link to your key pages.",
                recommendation="Optional: add Markdown links to your main pages for AI agents and coding tools.",
            )
        )
    else:
        findings.append(
            AuditFinding(
                category="llms_txt",
                severity="warning",
                title="No /llms.txt",
                detail=f"Nothing found at {llms_txt.url}.",
                recommendation="Optional: it helps AI agents and coding tools, but doesn't affect AI search rankings.",
            )
        )

    # 5. Answer-First Content Structure (30 pts)
    af_points = sum(_answer_first_points(answer_first))
    missing = _missing_content_signals(answer_first)
    findings.append(
        AuditFinding(
            category="content",
            severity="pass" if af_points >= 22 else "warning",
            title="Content is easy for AI to quote" if af_points >= 22 else "Content is hard for AI to quote",
            detail=(
                f"Missing: {', '.join(missing)}."
                if missing
                else "Has question headings, tables or lists, pricing, short answers and quotable facts."
            ),
            recommendation=(
                "Keep adding 40–60 word direct answers under buyer-question headings."
                if af_points >= 22
                else "Rewrite vague headings as buyer questions, answer each in 1–2 sentences, and add tables and concrete facts."
            ),
        )
    )

    return max(0, min(100, score)), findings


_NAT64_WELL_KNOWN = ipaddress.IPv6Network("64:ff9b::/96")


def _is_public_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    """Return True only for routable public unicast internet addresses (unwrapping IPv4-mapped/NAT64)."""
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped is not None:
            ip = ip.ipv4_mapped
        elif ip in _NAT64_WELL_KNOWN:
            ip = ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF)
    return ip.is_global and not ip.is_multicast


def _validate_url_syntax_and_literal(url: str) -> str | None:
    """Validate URL scheme/host and literal IPs; return hostname if DNS check is needed."""
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("URL must use http or https with a valid hostname.")

    host = parsed.hostname.lower().rstrip(".")
    if host == "localhost" or host.endswith((".local", ".internal", ".localhost")):
        raise ValueError("Target URL must be a public internet host.")

    # Direct IP literal check
    try:
        ip = ipaddress.ip_address(host)
        if not _is_public_ip(ip):
            raise ValueError("Target URL must resolve to a public internet address.")
        return None
    except ValueError as exc:
        if "public internet" in str(exc):
            raise
    return host


def _validate_resolved_ips(infos: list[tuple[object, ...]]) -> None:
    for info in infos:
        addr = info[4][0]  # type: ignore[index]
        try:
            ip = ipaddress.ip_address(str(addr))
        except ValueError:
            continue
        if not _is_public_ip(ip):
            raise ValueError("Target URL must resolve to a public internet address.")


def validate_public_url(url: str) -> None:
    """Reject non-HTTP(S) schemes and private, loopback, or link-local SSRF targets."""
    host = _validate_url_syntax_and_literal(url)
    if host is None:
        return
    try:
        infos = socket.getaddrinfo(host, None, proto=socket.IPPROTO_TCP)
    except OSError:
        return
    _validate_resolved_ips(infos)


async def validate_public_url_async(url: str) -> None:
    """Async variant of validate_public_url that resolves DNS without blocking the event loop."""
    host = _validate_url_syntax_and_literal(url)
    if host is None:
        return
    loop = asyncio.get_running_loop()
    try:
        infos = await loop.getaddrinfo(host, None, proto=socket.IPPROTO_TCP)
    except OSError:
        return
    _validate_resolved_ips(infos)


async def _safe_get_with_redirects(
    client: httpx.AsyncClient,
    url: str,
    max_hops: int = 5,
    request_timeout: float | None = None,
) -> tuple[httpx.Response | None, str | None]:
    """Fetch a URL while validating every redirect hop against non-public SSRF targets."""
    current = url
    for hop in range(max_hops + 1):
        try:
            resp = (
                await client.get(current, timeout=request_timeout)
                if request_timeout is not None
                else await client.get(current)
            )
        except httpx.HTTPError as exc:
            return None, f"{type(exc).__name__}: {exc}"

        if resp.status_code in {301, 302, 303, 307, 308} and resp.headers.get("location"):
            if hop >= max_hops:
                return None, f"Too many redirects (exceeded {max_hops} hops)."
            next_url = urljoin(current, resp.headers["location"].strip())
            try:
                await validate_public_url_async(next_url)
            except ValueError:
                return None, "Redirected to a non-public address."
            current = next_url
            continue
        return resp, None
    return None, f"Too many redirects (exceeded {max_hops} hops)."


def _pick_pricing_or_faq_link(
    internal_links: list[dict[str, str]],
    base_url: str,
) -> str | None:
    """Pick the best same-site /pricing, /plans, or /faq link (pricing prioritized)."""
    base_host = (urlparse(base_url).netloc or "").lower()
    best: tuple[int, str] | None = None
    for item in internal_links:
        link_url = item.get("url", "")
        parsed = urlparse(link_url)
        if not parsed.netloc or parsed.netloc.lower() != base_host:
            continue
        path = (parsed.path or "").lower().rstrip("/")
        if not path:
            continue
        if re.search(r"/(pricing|plans|faq)(?:/|$)", path):
            prio = 0 if "/pricing" in path else (1 if "/plans" in path else 2)
            if best is None or prio < best[0]:
                best = (prio, link_url)
    return best[1] if best else None


_SITEMAP_ROBOTS_RE = re.compile(r"^\s*sitemap\s*:\s*(\S+)", re.IGNORECASE | re.MULTILINE)
_SITEMAP_MAX_BYTES = 2_000_000


def sitemaps_listed_in_robots(robots_text: str, base_url: str) -> list[str]:
    """Absolute sitemap URLs declared with `Sitemap:` lines in robots.txt (any case)."""
    urls: list[str] = []
    for raw in _SITEMAP_ROBOTS_RE.findall(robots_text or ""):
        url = urljoin(base_url, raw.strip())
        if url.startswith(("http://", "https://")) and url not in urls:
            urls.append(url)
    return urls


def analyze_sitemap(body: bytes, url: str, truncated: bool = False) -> SitemapCheck:
    """Read a sitemap's bytes (plain or gzipped) and summarise what it lists."""
    if body[:2] == b"\x1f\x8b":
        try:
            body = zlib.decompressobj(16 + zlib.MAX_WBITS).decompress(body, _SITEMAP_MAX_BYTES)
        except zlib.error:
            return SitemapCheck(checked=True, exists=True, url=url, error="The compressed sitemap couldn't be opened.")
    text = body.decode("utf-8", errors="replace")
    head = text[:4000].lower()
    is_index = "<sitemapindex" in head
    if not is_index and "<urlset" not in head:
        return SitemapCheck(
            checked=True,
            exists=True,
            url=url,
            error="This file isn't an XML sitemap (no <urlset> or <sitemapindex>).",
        )
    return SitemapCheck(
        checked=True,
        exists=True,
        url=url,
        is_index=is_index,
        url_count=len(re.findall(r"<loc>", text, re.IGNORECASE)),
        count_is_partial=truncated,
        has_lastmod="<lastmod>" in text.lower(),
    )


async def _fetch_capped(
    client: httpx.AsyncClient, url: str, max_bytes: int = _SITEMAP_MAX_BYTES, max_hops: int = 5
) -> tuple[bytes | None, int | None, bool]:
    """GET a possibly huge file, reading at most max_bytes. Validates every hop is public.

    Returns (body, status_code, truncated); body is None when the request failed.
    """
    current = url
    for _ in range(max_hops + 1):
        try:
            await validate_public_url_async(current)
        except ValueError:
            return None, None, False
        try:
            async with client.stream("GET", current, timeout=8.0) as resp:
                if resp.status_code in {301, 302, 303, 307, 308} and resp.headers.get("location"):
                    current = urljoin(current, resp.headers["location"].strip())
                    continue
                if resp.status_code >= 400:
                    return None, resp.status_code, False
                chunks: list[bytes] = []
                size = 0
                async for chunk in resp.aiter_bytes():
                    chunks.append(chunk)
                    size += len(chunk)
                    if size >= max_bytes:
                        return b"".join(chunks)[:max_bytes], resp.status_code, True
                return b"".join(chunks), resp.status_code, False
        except httpx.HTTPError:
            return None, None, False
    return None, None, False


async def check_sitemap(client: httpx.AsyncClient, origin: str, robots_text: str) -> SitemapCheck:
    """Find the sitemap via robots.txt `Sitemap:` lines, else /sitemap.xml, and inspect it."""
    listed = sitemaps_listed_in_robots(robots_text, f"{origin}/")
    candidates = [(u, "robots.txt") for u in listed[:2]] + [(f"{origin}/sitemap.xml", "default location")]
    first_error: SitemapCheck | None = None
    for url, source in candidates:
        body, _, truncated = await _fetch_capped(client, url)
        if body is None:
            continue
        result = analyze_sitemap(body, url, truncated)
        result.source = source
        result.listed_in_robots = bool(listed)
        if not result.error:
            return result
        first_error = first_error or result
    if first_error:
        return first_error
    return SitemapCheck(checked=True, exists=False, url=f"{origin}/sitemap.xml", listed_in_robots=bool(listed))


def sitemap_finding(sitemap: SitemapCheck) -> AuditFinding:
    """Plain-language finding for the sitemap check (reported, not scored)."""
    if not sitemap.exists:
        listed_note = (
            "robots.txt lists a sitemap, but it didn't load."
            if sitemap.listed_in_robots
            else "Nothing at /sitemap.xml, and robots.txt doesn't list one."
        )
        return AuditFinding(
            category="crawlers",
            severity="warning",
            title="No sitemap found",
            detail=f"{listed_note} A sitemap is the list of pages bots use to find everything on your site.",
            recommendation=(
                "Publish /sitemap.xml with your key pages (WordPress, Shopify, Webflow and Wix can make one), "
                "then add a line like \"Sitemap: https://yoursite.com/sitemap.xml\" to robots.txt."
            ),
        )
    if sitemap.error:
        return AuditFinding(
            category="crawlers",
            severity="warning",
            title="Sitemap can't be read",
            detail=f"{sitemap.url}: {sitemap.error}",
            recommendation="Make sure the sitemap URL returns a valid XML sitemap, not a web page.",
        )
    if sitemap.is_index:
        count = f"Points to {'at least ' if sitemap.count_is_partial else ''}{sitemap.url_count} other sitemaps"
    else:
        count = f"Lists {'at least ' if sitemap.count_is_partial else ''}{sitemap.url_count} pages"
    if not sitemap.listed_in_robots:
        return AuditFinding(
            category="crawlers",
            severity="warning",
            title="Sitemap isn't listed in robots.txt",
            detail=f"{count} at {sitemap.url}, but robots.txt doesn't point to it, so some bots won't find it.",
            recommendation=f"Add this line to robots.txt: \"Sitemap: {sitemap.url}\"",
        )
    extras: list[str] = []
    if not sitemap.has_lastmod:
        extras.append("add <lastmod> dates so bots know which pages changed")
    return AuditFinding(
        category="crawlers",
        severity="pass",
        title="Sitemap found",
        detail=f"{count} at {sitemap.url}.",
        recommendation=(
            f"Optional: {' and '.join(extras)}." if extras else "Keep it updated when you add or remove pages."
        ),
    )


async def audit_website(
    url: str,
    timeout_seconds: float = 12.0,
    check_js_diff: bool = False,
    js_diff_timeout_seconds: float = 15.0,
) -> TechnicalAuditResult:
    """Fetch homepage, robots.txt, llms.txt and the sitemap, and produce a TechnicalAuditResult."""
    await validate_public_url_async(url)
    parsed = urlparse(url)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    robots_url = f"{origin}/robots.txt"
    llms_url = f"{origin}/llms.txt"

    headers = {
        "User-Agent": "OpticGEO-Auditor/0.1 (+https://opticgeo.dev)",
        "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
    }

    async with httpx.AsyncClient(timeout=timeout_seconds, follow_redirects=False, headers=headers) as client:
        (page_resp, page_err), (robots_resp, _), (llms_resp, _) = await asyncio.gather(
            _safe_get_with_redirects(client, url),
            _safe_get_with_redirects(client, robots_url),
            _safe_get_with_redirects(client, llms_url),
        )

        if page_resp is not None and page_resp.status_code < 400:
            render_check, schema_check, answer_first, context = analyze_html_document(
                page_resp.text, str(page_resp.url)
            )
            render_check.status_code = page_resp.status_code
            content_type = page_resp.headers.get("content-type", "").lower()
            if content_type and "html" not in content_type:
                render_check.page_checks = []

            followup_url = _pick_pricing_or_faq_link(context.internal_links, str(page_resp.url))
            if followup_url:
                sub_resp, _ = await _safe_get_with_redirects(client, followup_url, request_timeout=8.0)
                if sub_resp is not None and sub_resp.status_code < 400:
                    _, _, _, sub_ctx = analyze_html_document(sub_resp.text, str(sub_resp.url))
                    for snippet in sub_ctx.price_snippets:
                        if not any(snippet in s or s in snippet for s in context.price_snippets):
                            context.price_snippets.append(snippet)
                    seen_qs = {qa.get("question", "").strip().lower() for qa in context.qa_pairs}
                    for qa in sub_ctx.qa_pairs:
                        q_key = qa.get("question", "").strip().lower()
                        if q_key and q_key not in seen_qs:
                            seen_qs.add(q_key)
                            context.qa_pairs.append(qa)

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
    async with httpx.AsyncClient(timeout=timeout_seconds, follow_redirects=False, headers=headers) as client:
        try:
            sitemap_check = await asyncio.wait_for(check_sitemap(client, origin, robots_text), timeout=12.0)
        except TimeoutError:
            # Slow host: report nothing rather than wrongly saying there's no sitemap.
            sitemap_check = SitemapCheck(checked=False, url=f"{origin}/sitemap.xml")
    discovered_key_paths = [link["url"] for link in context.internal_links]
    crawler_statuses = parse_robots_txt(robots_text, key_paths=discovered_key_paths)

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
    if sitemap_check.checked:
        findings.append(sitemap_finding(sitemap_check))

    return TechnicalAuditResult(
        readiness_score=score,
        render_check=render_check,
        crawler_statuses=crawler_statuses,
        llms_txt=llms_check,
        sitemap=sitemap_check,
        schema_check=schema_check,
        answer_first=answer_first,
        findings=findings,
        extracted_context=context,
    )
