"""Perplexity Sonar AI visibility provider."""

from __future__ import annotations

import asyncio

import httpx

from app.models import CitedSource, EngineName, PromptProbeResult, ProviderMode, TechnicalAuditResult
from app.providers.base import extract_domain, heuristic_parse_answer


class PerplexityProvider:
    """Queries Perplexity Sonar API with native web citations."""

    engine: EngineName = "perplexity"
    mode: ProviderMode = "perplexity_sonar"

    def __init__(
        self,
        api_key: str,
        model: str = "sonar",
        max_concurrency: int = 4,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.api_key = api_key.strip()
        self.model_used = model
        self.max_concurrency = max(1, max_concurrency)
        self._transport = transport

    async def probe_prompts(
        self,
        prompts: list[str],
        brand_name: str,
        competitors: list[str],
        audit: TechnicalAuditResult,
    ) -> list[PromptProbeResult]:
        semaphore = asyncio.Semaphore(self.max_concurrency)
        async with httpx.AsyncClient(
            timeout=25.0,
            transport=self._transport,
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
            },
        ) as client:
            async def run_one(prompt: str) -> PromptProbeResult:
                async with semaphore:
                    return await self._probe_one(client, prompt, brand_name, competitors)

            return list(await asyncio.gather(*(run_one(p) for p in prompts)))

    async def _probe_one(
        self,
        client: httpx.AsyncClient,
        prompt: str,
        brand_name: str,
        competitors: list[str],
    ) -> PromptProbeResult:
        try:
            resp = await client.post(
                "https://api.perplexity.ai/chat/completions",
                json={
                    "model": self.model_used,
                    "temperature": 0.2,
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "Answer buyer software/service questions objectively with concrete "
                                "product recommendations, pricing notes, and key pros/cons."
                            ),
                        },
                        {"role": "user", "content": prompt},
                    ],
                },
            )
            resp.raise_for_status()
            data = resp.json()
        except (httpx.HTTPError, ValueError) as exc:
            return PromptProbeResult(
                prompt=prompt,
                engine=self.engine,
                mode=self.mode,
                raw_answer="",
                accuracy_notes=f"Perplexity probe failed: {type(exc).__name__}",
                error=str(exc),
            )

        raw_answer = (
            data.get("choices", [{}])[0].get("message", {}).get("content", "") or ""
        ).strip()

        raw_citations = data.get("citations") or []
        cited_sources: list[CitedSource] = []
        seen: set[str] = set()
        for url in raw_citations:
            if isinstance(url, str) and url not in seen:
                seen.add(url)
                dom = extract_domain(url)
                cited_sources.append(CitedSource(title=dom, url=url, domain=dom))

        parsed = heuristic_parse_answer(raw_answer, brand_name, competitors)
        return PromptProbeResult(
            prompt=prompt,
            engine=self.engine,
            mode=self.mode,
            raw_answer=raw_answer,
            brand_mentioned=parsed.brand_mentioned,
            brand_rank=parsed.brand_rank,
            sentiment=parsed.sentiment,
            accuracy_notes=parsed.accuracy_notes,
            mentioned_brands=parsed.mentioned_brands,
            competitors_mentioned=parsed.competitors_mentioned,
            cited_sources=cited_sources,
            web_search_queries=[prompt],
        )
