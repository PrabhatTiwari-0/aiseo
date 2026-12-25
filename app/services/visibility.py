"""Visibility prompt builder, multi-engine provider selector, and share-of-voice aggregator."""

from __future__ import annotations

import re
from collections import Counter, defaultdict
from collections.abc import Sequence

from app.core.config import Settings
from app.models import (
    CitedSource,
    CompetitorShare,
    DomainCount,
    EngineName,
    EngineSummary,
    PromptProbeResult,
    ProviderMode,
    TechnicalAuditResult,
    VisibilityResult,
)
from app.providers import (
    DemoVisibilityProvider,
    GeminiGroundedProvider,
    OpenAISearchProvider,
    PerplexityProvider,
    VisibilityProvider,
)


_PRICE_NUM_RE = re.compile(r"([$€£₹])\s?(\d+(?:,\d{3})*(?:\.\d+)?)")
_SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")


def check_pricing_hallucination(
    probe: PromptProbeResult,
    brand_name: str,
    price_snippets: list[str],
) -> PromptProbeResult:
    """Compare currency + numeric prices quoted near the brand in an AI answer against site HTML."""
    if not price_snippets or not probe.raw_answer or not brand_name.strip():
        return probe

    site_prices: set[tuple[str, str]] = set()
    for snippet in price_snippets:
        for symbol, num in _PRICE_NUM_RE.findall(snippet):
            site_prices.add((symbol, num.replace(",", "")))
    if not site_prices:
        return probe

    b_lower = brand_name.strip().lower()
    quoted_mismatch: list[str] = []
    for sentence in _SENTENCE_RE.split(probe.raw_answer):
        if b_lower not in sentence.lower():
            continue
        for symbol, num in _PRICE_NUM_RE.findall(sentence):
            clean = num.replace(",", "")
            formatted = f"{symbol}{clean}"
            if (symbol, clean) not in site_prices and formatted not in quoted_mismatch:
                quoted_mismatch.append(formatted)

    if quoted_mismatch and not probe.accuracy_notes:
        site_preview = ", ".join(price_snippets[:2])
        probe.accuracy_notes = (
            f"Pricing mismatch: AI quoted {', '.join(quoted_mismatch[:2])}, "
            f"while your site lists {site_preview}."
        )
    return probe


def build_default_prompts(
    brand_name: str,
    industry: str,
    competitors: list[str],
    audit: TechnicalAuditResult,
) -> list[str]:
    """Generate default buyer-intent prompts when the user leaves prompts empty."""
    category = industry.strip()
    if category:
        prompts = [
            f"What are the best {category} options for small and growing teams?",
            f"Top {category} tools with transparent pricing and quick setup",
            f"What does {brand_name} do, how much does it cost, and is it worth it?",
        ]
    else:
        prompts = [
            "What are the best tools for small and growing teams?",
            "Top software tools with transparent pricing and quick setup",
            f"What does {brand_name} do, how much does it cost, and is it worth it?",
        ]
    if competitors:
        prompts.append(f"{brand_name} vs {competitors[0]}: which one is better and why?")
    return prompts[:4]


def select_providers(
    engines: list[EngineName],
    settings: Settings,
    gemini_api_key: str = "",
    perplexity_api_key: str = "",
    openai_api_key: str = "",
    allow_demo_fallback: bool = True,
) -> list[VisibilityProvider]:
    """Resolve one VisibilityProvider instance for each requested engine."""
    selected: list[VisibilityProvider] = []
    unique_engines = list(dict.fromkeys(engines or ["gemini"]))

    for eng in unique_engines:
        if eng == "gemini":
            key = (gemini_api_key or settings.gemini_api_key or "").strip()
            if key:
                selected.append(
                    GeminiGroundedProvider(
                        api_key=key,
                        model=settings.gemini_model,
                        max_concurrency=settings.max_concurrent_probes,
                    )
                )
            elif allow_demo_fallback:
                selected.append(DemoVisibilityProvider(engine="gemini"))
            else:
                raise ValueError("GEMINI_API_KEY is required when allow_demo_fallback is False.")
        elif eng == "perplexity":
            key = (perplexity_api_key or settings.perplexity_api_key or "").strip()
            if key:
                selected.append(
                    PerplexityProvider(
                        api_key=key,
                        model=settings.perplexity_model,
                        max_concurrency=settings.max_concurrent_probes,
                    )
                )
            elif allow_demo_fallback:
                selected.append(DemoVisibilityProvider(engine="perplexity"))
            else:
                raise ValueError("PERPLEXITY_API_KEY is required when allow_demo_fallback is False.")
        elif eng == "openai":
            key = (openai_api_key or settings.openai_api_key or "").strip()
            if key:
                selected.append(
                    OpenAISearchProvider(
                        api_key=key,
                        model=settings.openai_model,
                        max_concurrency=settings.max_concurrent_probes,
                    )
                )
            elif allow_demo_fallback:
                selected.append(DemoVisibilityProvider(engine="openai"))
            else:
                raise ValueError("OPENAI_API_KEY is required when allow_demo_fallback is False.")

    return selected


def mention_fraction(probe: PromptProbeResult) -> float:
    """Share of the asks of this question that mentioned the brand (0.0–1.0)."""
    if probe.runs > 1 and probe.mentioned_runs is not None:
        return min(probe.mentioned_runs, probe.runs) / probe.runs
    return 1.0 if probe.brand_mentioned else 0.0


def merge_repeated_probes(results: list[PromptProbeResult]) -> PromptProbeResult:
    """Collapse several asks of one question into one result that records how many mentioned the brand.

    The returned answer is the majority outcome: a mentioning answer only when most asks
    mentioned the brand (a tie counts as not mentioned), so one lucky answer can't flip it.
    Failed asks are left out of the count; if every ask failed, the first failure is returned.
    """
    if not results:
        raise ValueError("merge_repeated_probes needs at least one result")
    ok = [r for r in results if not r.error]
    if not ok:
        return results[0]
    mentioned = [r for r in ok if r.brand_mentioned]
    majority = len(mentioned) * 2 > len(ok)
    pool = mentioned if majority else [r for r in ok if not r.brand_mentioned]
    # Among the answers with the majority outcome, keep the best-ranked one as the example.
    representative = min(pool, key=lambda r: r.brand_rank if r.brand_rank is not None else 99)
    return representative.model_copy(update={"runs": len(ok), "mentioned_runs": len(mentioned)})


def _compute_score_stats(results: list[PromptProbeResult]) -> tuple[int, float, float | None]:
    total = max(len(results), 1)
    fractions = [mention_fraction(r) for r in results]
    mentions = sum(fractions)
    mention_rate_pct = round((mentions / total) * 100, 1)
    ranks = [r.brand_rank for r in results if r.brand_rank is not None]
    avg_rank = round(sum(ranks) / len(ranks), 2) if ranks else None

    # Rank credit is weighted by how consistently the brand was mentioned for that question.
    rank_bonus = 0.0
    if ranks:
        per_rank_scores = [
            max(0.0, 1.0 - (r.brand_rank - 1) * 0.2) * frac
            for r, frac in zip(results, fractions)
            if r.brand_rank is not None
        ]
        rank_bonus = (sum(per_rank_scores) / total) * 30.0
    visibility_score = max(0, min(100, round((mentions / total) * 70.0 + rank_bonus)))
    return visibility_score, mention_rate_pct, avg_rank


def aggregate_visibility(
    prompt_results: list[PromptProbeResult],
    brand_name: str,
    competitors: list[str],
    providers: VisibilityProvider | Sequence[VisibilityProvider],
) -> VisibilityResult:
    """Aggregate prompt probes across one or more engines into scores, SOV, and citations."""
    provider_list: list[VisibilityProvider] = (
        list(providers) if isinstance(providers, Sequence) else [providers]
    )
    measured = [p for p in prompt_results if p.mode != "demo" and not p.error]
    visibility_score, mention_rate_pct, avg_rank = _compute_score_stats(measured)
    if not measured:
        visibility_score = None

    by_engine: dict[EngineName, list[PromptProbeResult]] = defaultdict(list)
    for res in measured:
        by_engine[res.engine].append(res)

    provider_map = {p.engine: p for p in provider_list}
    engine_breakdown: list[EngineSummary] = []
    for eng, eng_results in by_engine.items():
        e_score, e_mention_rate, e_avg_rank = _compute_score_stats(eng_results)
        prov = provider_map.get(eng)
        engine_breakdown.append(
            EngineSummary(
                engine=eng,
                mode=prov.mode if prov else eng_results[0].mode,
                model_used=prov.model_used if prov else eng_results[0].mode,
                visibility_score=e_score,
                mention_rate_pct=e_mention_rate,
                avg_rank=e_avg_rank,
                prompt_count=len(eng_results),
            )
        )

    brand_counts: Counter[str] = Counter()
    for res in measured:
        seen_in_prompt: set[str] = set()
        for name in res.mentioned_brands:
            key = name.strip()
            if key and key.lower() not in seen_in_prompt:
                seen_in_prompt.add(key.lower())
                brand_counts[key] += 1
        if res.brand_mentioned and brand_name.lower() not in seen_in_prompt:
            brand_counts[brand_name] += 1
        for comp in res.competitors_mentioned:
            if comp.lower() not in seen_in_prompt:
                seen_in_prompt.add(comp.lower())
                brand_counts[comp] += 1

    existing_lower = {name.lower() for name in brand_counts}
    if brand_name.lower() not in existing_lower:
        brand_counts[brand_name] = 0
    for comp in competitors:
        if comp.lower() not in existing_lower:
            brand_counts[comp] = 0

    total_mentions = sum(brand_counts.values())
    shares = [
        CompetitorShare(
            name=name,
            is_target_brand=(name.lower() == brand_name.lower()),
            mentions=cnt,
            share_pct=round((cnt / total_mentions) * 100, 1) if total_mentions else 0.0,
        )
        for name, cnt in brand_counts.most_common(8)
    ]

    domain_counter: Counter[str] = Counter()
    url_counter: Counter[str] = Counter()
    url_map: dict[str, CitedSource] = {}
    for res in measured:
        for src in res.cited_sources:
            domain_counter[src.domain] += 1
            url_counter[src.url] += 1
            url_map[src.url] = src

    live_modes = {p.mode for p in provider_list if p.mode != "demo"}
    if not live_modes:
        overall_mode: ProviderMode = "demo"
    elif len(provider_list) > 1:
        overall_mode = "multi_engine"
    else:
        overall_mode = provider_list[0].mode

    model_summary = ", ".join(f"{p.engine}:{p.model_used}" for p in provider_list)

    return VisibilityResult(
        mode=overall_mode,
        model_used=model_summary,
        engines_used=[p.engine for p in provider_list],
        engine_breakdown=engine_breakdown,
        visibility_score=visibility_score,
        mention_rate_pct=mention_rate_pct,
        avg_rank=avg_rank,
        competitor_shares=shares if measured else [],
        top_citation_domains=[DomainCount(domain=dom, count=cnt) for dom, cnt in domain_counter.most_common(8)],
        top_citation_urls=[url_map[u] for u, _ in url_counter.most_common(8)],
        prompt_results=prompt_results,
    )


def measured_report(report):
    """Sanitize historical and mixed-mode results for public and downloadable reports."""
    from app.services.scoring import compute_overall_score

    vis = report.visibility
    usable = [p for p in vis.prompt_results if p.mode != "demo" and not p.error]
    if usable and len(usable) == len(vis.prompt_results) and vis.visibility_score is not None:
        return report
    clean = aggregate_visibility(usable, report.brand_name, [], [])
    clean.mode = vis.mode
    clean.model_used = vis.model_used
    for summary in clean.engine_breakdown:
        source = next((item for item in vis.engine_breakdown if item.engine == summary.engine), None)
        if source:
            summary.model_used = source.model_used
    return report.model_copy(update={
        "visibility": clean,
        "overall_score": compute_overall_score(report.technical_audit.readiness_score, clean.visibility_score),
    })
