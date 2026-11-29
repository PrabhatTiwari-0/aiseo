"""Google Gemini provider with Google Search grounding and structured extraction."""

from __future__ import annotations

import asyncio

from google import genai
from google.genai import types

from app.models import CitedSource, EngineName, PromptProbeResult, ProviderMode, TechnicalAuditResult
from app.providers.base import ParsedVisibility, extract_domain, heuristic_parse_answer


def extract_citations(response: types.GenerateContentResponse) -> tuple[list[CitedSource], list[str]]:
    """Extract cited web sources and search queries from Gemini grounding metadata."""
    sources: list[CitedSource] = []
    seen_urls: set[str] = set()
    search_queries: list[str] = []

    candidates = getattr(response, "candidates", None) or []
    if not candidates:
        return sources, search_queries

    metadata = getattr(candidates[0], "grounding_metadata", None)
    if not metadata:
        return sources, search_queries

    for query in getattr(metadata, "web_search_queries", None) or []:
        if query and query not in search_queries:
            search_queries.append(query)

    for chunk in getattr(metadata, "grounding_chunks", None) or []:
        web = getattr(chunk, "web", None)
        if not web or not getattr(web, "uri", None):
            continue
        uri = str(web.uri)
        if uri in seen_urls:
            continue
        seen_urls.add(uri)
        title = str(getattr(web, "title", "") or "")
        sources.append(
            CitedSource(
                title=title or extract_domain(uri),
                url=uri,
                domain=extract_domain(uri, title),
            )
        )

    return sources, search_queries


class GeminiGroundedProvider:
    """Probes Gemini with Google Search grounding enabled and parses brand visibility."""

    engine: EngineName = "gemini"
    mode: ProviderMode = "gemini_grounded"

    def __init__(self, api_key: str, model: str = "gemini-2.5-flash", max_concurrency: int = 4) -> None:
        self.api_key = api_key.strip()
        self.model_used = model
        self.max_concurrency = max(1, max_concurrency)
        self._client = genai.Client(api_key=self.api_key)

    async def probe_prompts(
        self,
        prompts: list[str],
        brand_name: str,
        competitors: list[str],
        audit: TechnicalAuditResult,
    ) -> list[PromptProbeResult]:
        """Run all prompts concurrently within the configured semaphore bound."""
        site_summary = (
            f"Title: {audit.extracted_context.title}; "
            f"Description: {audit.extracted_context.description}; "
            f"Price snippets: {'; '.join(audit.extracted_context.price_snippets) or 'Not detected'}"
        )
        semaphore = asyncio.Semaphore(self.max_concurrency)

        async def run_guarded(prompt: str) -> PromptProbeResult:
            async with semaphore:
                return await self._probe_one(prompt, brand_name, competitors, site_summary)

        return list(await asyncio.gather(*(run_guarded(p) for p in prompts)))

    async def _probe_one(
        self,
        prompt: str,
        brand_name: str,
        competitors: list[str],
        site_summary: str,
    ) -> PromptProbeResult:
        try:
            grounded_response = await self._client.aio.models.generate_content(
                model=self.model_used,
                contents=(
                    "Answer this buyer question concisely and objectively with concrete product or "
                    "service recommendations, pricing notes if available, and key pros/cons:\n\n"
                    f"{prompt}"
                ),
                config=types.GenerateContentConfig(
                    tools=[types.Tool(google_search=types.GoogleSearch())],
                    temperature=0.2,
                ),
            )
        except Exception as exc:  # noqa: BLE001 — isolate per-prompt SDK/network failure
            return PromptProbeResult(
                prompt=prompt,
                engine=self.engine,
                mode="gemini_grounded",
                raw_answer="",
                accuracy_notes=f"Probe failed: {type(exc).__name__}",
                error=str(exc),
            )

        raw_answer = (grounded_response.text or "").strip()
        cited_sources, web_search_queries = extract_citations(grounded_response)
        parsed = await self._parse_answer(raw_answer, brand_name, competitors, site_summary)

        return PromptProbeResult(
            prompt=prompt,
            engine=self.engine,
            mode="gemini_grounded",
            raw_answer=raw_answer,
            brand_mentioned=parsed.brand_mentioned,
            brand_rank=parsed.brand_rank,
            sentiment=parsed.sentiment,
            accuracy_notes=parsed.accuracy_notes,
            mentioned_brands=parsed.mentioned_brands,
            competitors_mentioned=parsed.competitors_mentioned,
            cited_sources=cited_sources,
            web_search_queries=web_search_queries,
        )

    async def _parse_answer(
        self,
        raw_answer: str,
        brand_name: str,
        competitors: list[str],
        site_summary: str,
    ) -> ParsedVisibility:
        parser_prompt = (
            f"Target brand: {brand_name}\n"
            f"Tracked competitors: {', '.join(competitors) if competitors else 'None specified'}\n"
            f"Verified site context for {brand_name}: {site_summary}\n\n"
            f"AI Search Answer to analyze:\n\"\"\"\n{raw_answer[:6000]}\n\"\"\"\n\n"
            "Extract: whether the target brand is mentioned, its 1-based rank among recommended brands "
            "(null if absent), sentiment toward the target brand ('absent' if not mentioned), short "
            "accuracy_notes comparing stated facts/pricing to the site context, all brand/product names "
            "mentioned in order, and which tracked competitors were mentioned."
        )
        try:
            parse_resp = await self._client.aio.models.generate_content(
                model=self.model_used,
                contents=parser_prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=ParsedVisibility,
                    temperature=0.0,
                ),
            )
            if isinstance(parse_resp.parsed, ParsedVisibility):
                return parse_resp.parsed
            return ParsedVisibility.model_validate_json(parse_resp.text or "{}")
        except Exception:  # noqa: BLE001 — fall back to heuristic parser on SDK/schema error
            return heuristic_parse_answer(raw_answer, brand_name, competitors)
