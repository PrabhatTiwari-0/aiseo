"""Deterministic demo visibility provider for offline/no-key usage."""

from __future__ import annotations

from typing import Literal
from urllib.parse import urlparse

from app.models import CitedSource, EngineName, PromptProbeResult, ProviderMode, TechnicalAuditResult


class DemoVisibilityProvider:
    """Simulates grounded AI search responses based on the site's technical audit."""

    mode: ProviderMode = "demo"

    def __init__(self, engine: EngineName = "demo") -> None:
        self.engine: EngineName = engine
        self.model_used = (
            f"demo-simulator ({engine} — add API key for live search)"
            if engine != "demo"
            else "demo-simulator (set API keys for live search)"
        )

    async def probe_prompts(
        self,
        prompts: list[str],
        brand_name: str,
        competitors: list[str],
        audit: TechnicalAuditResult,
    ) -> list[PromptProbeResult]:
        comp_list = competitors or ["Competitor A", "Competitor B", "Competitor C"]
        high_readiness = audit.readiness_score >= 65
        domain = urlparse(audit.render_check.final_url).netloc or "example.com"
        offset = {"gemini": 0, "perplexity": 1, "openai": 2, "demo": 0}.get(self.engine, 0)

        return [
            self._simulate_prompt(idx + offset, prompt, brand_name, comp_list, high_readiness, domain, audit)
            for idx, prompt in enumerate(prompts)
        ]

    def _simulate_prompt(
        self,
        idx: int,
        prompt: str,
        brand_name: str,
        comp_list: list[str],
        high_readiness: bool,
        domain: str,
        audit: TechnicalAuditResult,
    ) -> PromptProbeResult:
        is_brand_query = brand_name.lower() in prompt.lower()
        mentioned = is_brand_query or (high_readiness and idx % 2 == 1)
        engine_label = self.engine.upper() if self.engine != "demo" else "DEMO"

        if is_brand_query:
            ordered = [brand_name, *comp_list[:2]]
            rank: int | None = 1
            sentiment: Literal["positive", "neutral", "negative", "absent"] = (
                "positive" if audit.answer_first.has_pricing_signals else "neutral"
            )
            answer = (
                f"[{engine_label} DEMO] {brand_name} ({domain}) provides tools aligned with your search. "
                + (
                    "Structured metadata helps verify its core offering."
                    if audit.schema_check.found_types
                    else "Pricing details are partially visible on-page, though FAQPage schema is missing."
                )
            )
            notes = (
                "Pricing signals detected on homepage."
                if audit.answer_first.has_pricing_signals
                else "Pricing/facts could be clearer in Answer-First blocks."
            )
        elif mentioned:
            ordered = [comp_list[0], brand_name, *comp_list[1:3]]
            rank = 2
            sentiment = "neutral"
            answer = (
                f"[{engine_label} DEMO] For '{prompt}', leading options include {comp_list[0]}, "
                f"{brand_name}, and {comp_list[1] if len(comp_list) > 1 else 'alternatives'}. "
                f"{comp_list[0]} leads due to broad review coverage, while {brand_name} is noted as an emerging option."
            )
            notes = "Brand appeared at position #2, but third-party citation volume trails top competitor."
        else:
            ordered = comp_list[:3]
            rank = None
            sentiment = "absent"
            answer = (
                f"[{engine_label} DEMO] Top recommendations for '{prompt}' are {', '.join(ordered)}. "
                f"{brand_name} was not surfaced in this simulated answer because technical AI-readiness "
                f"score is {audit.readiness_score}/100 and off-site citations are sparse."
            )
            notes = f"{brand_name} omitted; competitors dominate listicle and review citations."

        sources = [
            CitedSource(title="G2 Category Leaders", url="https://www.g2.com/categories", domain="g2.com"),
            CitedSource(title="Industry Comparison Guide", url="https://www.reddit.com/r/SaaS/", domain="reddit.com"),
        ]
        if is_brand_query:
            sources.append(CitedSource(title=brand_name, url=audit.render_check.final_url, domain=domain))

        return PromptProbeResult(
            prompt=prompt,
            engine=self.engine,
            mode="demo",
            raw_answer=answer,
            brand_mentioned=mentioned,
            brand_rank=rank,
            sentiment=sentiment,
            accuracy_notes=notes,
            mentioned_brands=ordered,
            competitors_mentioned=[c for c in comp_list if c in ordered],
            cited_sources=sources,
            web_search_queries=[prompt],
        )
