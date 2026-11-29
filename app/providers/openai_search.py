"""OpenAI Responses API provider with web_search_preview tool."""

from __future__ import annotations

import asyncio

import httpx

from app.models import CitedSource, EngineName, PromptProbeResult, ProviderMode, TechnicalAuditResult
from app.providers.base import extract_domain, heuristic_parse_answer


class OpenAISearchProvider:
    """Queries OpenAI Responses API with web search enabled and extracts URL citations."""

    engine: EngineName = "openai"
    mode: ProviderMode = "openai_web_search"

    def __init__(
        self,
        api_key: str,
        model: str = "gpt-4o-mini",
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
            timeout=30.0,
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
                "https://api.openai.com/v1/responses",
                json={
                    "model": self.model_used,
                    "tools": [{"type": "web_search_preview"}],
                    "input": (
                        "Answer this buyer question concisely and objectively with concrete product "
                        f"recommendations and pricing notes:\n\n{prompt}"
                    ),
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
                accuracy_notes=f"OpenAI probe failed: {type(exc).__name__}",
                error=str(exc),
            )

        text_chunks: list[str] = []
        cited_sources: list[CitedSource] = []
        seen_urls: set[str] = set()

        if isinstance(data.get("output_text"), str) and data["output_text"].strip():
            text_chunks.append(data["output_text"].strip())

        for item in data.get("output") or []:
            for content in item.get("content") or []:
                if not text_chunks and isinstance(content.get("text"), str):
                    text_chunks.append(content["text"].strip())
                for ann in content.get("annotations") or []:
                    if ann.get("type") == "url_citation" and ann.get("url"):
                        url = str(ann["url"])
                        if url not in seen_urls:
                            seen_urls.add(url)
                            dom = extract_domain(url)
                            cited_sources.append(
                                CitedSource(title=str(ann.get("title") or dom), url=url, domain=dom)
                            )

        raw_answer = "\n".join(text_chunks).strip()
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
