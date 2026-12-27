"""Scan orchestration service coordinating auditing, multi-engine probing, caching, and storage."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from uuid import uuid4

from app.core.config import Settings
from app.models import (
    ActionCategory,
    ActionPlan,
    FollowupProbeRequest,
    GraphPayload,
    PromptProbeResult,
    ScanReport,
    ScanRequest,
    TechnicalAuditResult,
    VerifyResponse,
    VerifyResult,
)
from app.providers import VisibilityProvider
from app.repositories import ScanRepository
from app.services.action_plan import build_action_plan
from app.services.auditor import audit_website
from app.services.generators import build_generated_fixes
from app.services.graph import build_citation_graph, build_kova_sandbox_report
from app.services.scoring import compute_overall_score
from app.services.visibility import (
    aggregate_visibility,
    build_default_prompts,
    check_pricing_hallucination,
    merge_repeated_probes,
    select_providers,
)

SANDBOX_SCAN_ID = "kova-sandbox"


class SandboxReadOnlyError(Exception):
    """Raised when trying to change or live-verify the built-in demo report."""


class ScanService:
    """High-level use-case service reusable from FastAPI routes, CLIs, or background workers."""

    def __init__(self, settings: Settings, repository: ScanRepository) -> None:
        self.settings = settings
        self.repository = repository

    def _resolve_providers(self, payload: ScanRequest) -> list[VisibilityProvider]:
        return select_providers(
            engines=list(payload.engines),
            settings=self.settings,
            gemini_api_key=(payload.gemini_api_key or "").strip(),
            perplexity_api_key=(payload.perplexity_api_key or "").strip(),
            openai_api_key=(payload.openai_api_key or "").strip(),
            allow_demo_fallback=payload.allow_demo_fallback,
        )

    async def _probe_with_cache(
        self,
        provider: VisibilityProvider,
        prompt: str,
        brand_name: str,
        competitors: list[str],
        audit: TechnicalAuditResult,
        use_cache: bool,
    ) -> PromptProbeResult:
        # Live engines are asked the same question several times (answers vary); the
        # simulator is deterministic, so once is enough.
        repeats = 1 if provider.mode == "demo" else self.settings.visibility_repeats
        # The parsed result depends on the brand, competitors and repeat count, not just the
        # question, so they are part of the cache key.
        comp_key = ",".join(sorted(c.strip().lower() for c in competitors if c.strip()))
        cache_model = f"{provider.model_used}|{brand_name.strip().lower()}|{comp_key}|x{repeats}"
        if use_cache and provider.mode != "demo":
            cached = self.repository.get_cached_probe(
                engine=provider.engine,
                model=cache_model,
                prompt=prompt,
                ttl_hours=self.settings.prompt_cache_ttl_hours,
            )
            if cached is not None:
                return cached

        results = await provider.probe_prompts(
            prompts=[prompt] * repeats,
            brand_name=brand_name,
            competitors=competitors,
            audit=audit,
        )
        probe = merge_repeated_probes(results) if repeats > 1 else results[0]
        probe = check_pricing_hallucination(probe, brand_name, audit.extracted_context.price_snippets)
        if use_cache and provider.mode != "demo" and not probe.error:
            self.repository.set_cached_probe(
                engine=provider.engine,
                model=cache_model,
                prompt=prompt,
                probe=probe,
            )
        return probe

    async def execute_scan(self, payload: ScanRequest) -> ScanReport:
        """Run the full multi-engine OpticGEO pipeline and persist the resulting ScanReport."""
        technical_audit = await audit_website(
            url=payload.url,
            timeout_seconds=self.settings.http_timeout_seconds,
            check_js_diff=payload.check_js_diff,
            js_diff_timeout_seconds=self.settings.js_diff_timeout_seconds,
        )
        prompts = payload.prompts or build_default_prompts(
            brand_name=payload.brand_name,
            industry=payload.industry,
            competitors=payload.competitors,
            audit=technical_audit,
        )
        providers = self._resolve_providers(payload)

        semaphore = asyncio.Semaphore(self.settings.max_concurrent_probes)

        async def guarded_probe(provider: VisibilityProvider, prompt: str) -> PromptProbeResult:
            async with semaphore:
                return await self._probe_with_cache(
                    provider=provider,
                    prompt=prompt,
                    brand_name=payload.brand_name,
                    competitors=payload.competitors,
                    audit=technical_audit,
                    use_cache=payload.use_cache,
                )

        tasks = [guarded_probe(prov, prompt) for prov in providers for prompt in prompts]
        probe_results = list(await asyncio.gather(*tasks))

        return await self._finalize_report(
            payload=payload,
            technical_audit=technical_audit,
            providers=providers,
            probe_results=probe_results,
        )

    async def stream_scan(self, payload: ScanRequest) -> AsyncIterator[tuple[str, dict[str, object]]]:
        """Execute a multi-engine scan while yielding real-time SSE events."""
        # Resolve providers up front: whether an engine falls back to the demo simulator
        # depends only on API keys, so clients can be told before any probing happens.
        providers = self._resolve_providers(payload)
        yield (
            "stage",
            {
                "step": "audit",
                "message": (
                    "Auditing robots.txt, SSR HTML, JSON-LD, /llms.txt"
                    + (" + headless JS diff..." if payload.check_js_diff else "...")
                ),
                "engines": [prov.engine for prov in providers],
                "simulated_engines": [prov.engine for prov in providers if prov.mode == "demo"],
            },
        )
        technical_audit = await audit_website(
            url=payload.url,
            timeout_seconds=self.settings.http_timeout_seconds,
            check_js_diff=payload.check_js_diff,
            js_diff_timeout_seconds=self.settings.js_diff_timeout_seconds,
        )
        yield ("audit_complete", {"technical_audit": technical_audit.model_dump()})

        prompts = payload.prompts or build_default_prompts(
            brand_name=payload.brand_name,
            industry=payload.industry,
            competitors=payload.competitors,
            audit=technical_audit,
        )
        work_items = [(prov, prompt) for prov in providers for prompt in prompts]
        total_probes = len(work_items)

        yield (
            "stage",
            {
                "step": "visibility",
                "message": f"Probing {len(prompts)} prompt(s) across {len(providers)} engine(s)...",
                "total_prompts": total_probes,
                # Planned work items in index order so clients can render placeholders
                # before each `prompt_probed` event (which carries the same `index`).
                "planned": [
                    {
                        "index": i,
                        "engine": prov.engine,
                        "prompt": prompt,
                        "simulated": prov.mode == "demo",
                    }
                    for i, (prov, prompt) in enumerate(work_items)
                ],
            },
        )

        semaphore = asyncio.Semaphore(self.settings.max_concurrent_probes)

        async def probe_indexed(
            idx: int, provider: VisibilityProvider, prompt_text: str
        ) -> tuple[int, PromptProbeResult]:
            async with semaphore:
                probe = await self._probe_with_cache(
                    provider=provider,
                    prompt=prompt_text,
                    brand_name=payload.brand_name,
                    competitors=payload.competitors,
                    audit=technical_audit,
                    use_cache=payload.use_cache,
                )
                return idx, probe

        ordered_probes: dict[int, PromptProbeResult] = {}
        tasks = [
            asyncio.create_task(probe_indexed(i, prov, prompt))
            for i, (prov, prompt) in enumerate(work_items)
        ]
        for completed in asyncio.as_completed(tasks):
            idx, probe = await completed
            ordered_probes[idx] = probe
            yield (
                "prompt_probed",
                {
                    "index": idx,
                    "completed": len(ordered_probes),
                    "total": total_probes,
                    "probe": probe.model_dump(),
                },
            )

        probe_results = [ordered_probes[i] for i in range(total_probes)]

        yield ("stage", {"step": "fixes", "message": "Generating /llms.txt, JSON-LD, and Answer-First rewrites..."})
        report = await self._finalize_report(
            payload=payload,
            technical_audit=technical_audit,
            providers=providers,
            probe_results=probe_results,
        )
        graph = build_citation_graph(report)
        yield ("scan_complete", {"report": report.model_dump(), "graph": graph.model_dump()})

    async def _finalize_report(
        self,
        *,
        payload: ScanRequest,
        technical_audit: TechnicalAuditResult,
        providers: list[VisibilityProvider],
        probe_results: list[PromptProbeResult],
    ) -> ScanReport:
        active_gemini_key = (payload.gemini_api_key or self.settings.gemini_api_key or "").strip()
        visibility = aggregate_visibility(
            prompt_results=probe_results,
            brand_name=payload.brand_name,
            competitors=payload.competitors,
            providers=providers,
        )
        fixes = await build_generated_fixes(
            brand_name=payload.brand_name,
            url=technical_audit.render_check.final_url,
            industry=payload.industry,
            competitors=payload.competitors,
            audit=technical_audit,
            visibility=visibility,
            api_key=active_gemini_key,
            model=self.settings.gemini_model,
        )
        overall_score = compute_overall_score(
            technical_audit.readiness_score, visibility.visibility_score
        )
        report = ScanReport(
            id=uuid4().hex[:12],
            created_at=datetime.now(UTC).isoformat(),
            url=technical_audit.render_check.final_url,
            brand_name=payload.brand_name,
            industry=payload.industry,
            competitors=payload.competitors,
            overall_score=overall_score,
            technical_audit=technical_audit,
            visibility=visibility,
            fixes=fixes,
        )
        self.repository.save(report)
        return report

    async def probe_followup(
        self, scan_id: str, payload: FollowupProbeRequest
    ) -> tuple[ScanReport, GraphPayload] | None:
        """Append one new buyer prompt probe to an existing scan (or sandbox clone)."""
        base_report = (
            build_kova_sandbox_report()
            if scan_id == "kova-sandbox"
            else self.repository.get(scan_id)
        )
        if base_report is None:
            return None

        providers = select_providers(
            engines=[payload.engine],
            settings=self.settings,
            gemini_api_key=(payload.gemini_api_key or "").strip(),
            allow_demo_fallback=payload.allow_demo_fallback,
        )
        provider = providers[0]
        new_probe = await self._probe_with_cache(
            provider=provider,
            prompt=payload.prompt.strip(),
            brand_name=base_report.brand_name,
            competitors=base_report.competitors,
            audit=base_report.technical_audit,
            use_cache=True,
        )

        combined_probes = [*base_report.visibility.prompt_results, new_probe]
        active_engines = list(dict.fromkeys([*base_report.visibility.engines_used, provider.engine]))
        all_providers = select_providers(
            engines=[e for e in active_engines if e != "demo"] or ["gemini"],  # type: ignore[misc]
            settings=self.settings,
            gemini_api_key=(payload.gemini_api_key or "").strip(),
            allow_demo_fallback=True,
        )
        updated_visibility = aggregate_visibility(
            prompt_results=combined_probes,
            brand_name=base_report.brand_name,
            competitors=base_report.competitors,
            providers=all_providers,
        )
        updated_overall = compute_overall_score(
            base_report.technical_audit.readiness_score, updated_visibility.visibility_score
        )
        updated_report = base_report.model_copy(
            update={
                "id": uuid4().hex[:12] if scan_id == "kova-sandbox" else base_report.id,
                "overall_score": updated_overall,
                "visibility": updated_visibility,
            }
        )
        if scan_id != "kova-sandbox":
            self.repository.save(updated_report)
        return updated_report, build_citation_graph(updated_report)

    # -- Action plan ------------------------------------------------------------

    def _load_report(self, scan_id: str) -> ScanReport | None:
        if scan_id == SANDBOX_SCAN_ID:
            return build_kova_sandbox_report()
        return self.repository.get(scan_id)

    def get_action_plan(self, scan_id: str) -> ActionPlan | None:
        """Prioritized fixes for a scan, merged with saved progress and live re-checks."""
        report = self._load_report(scan_id)
        if report is None:
            return None
        sandbox = scan_id == SANDBOX_SCAN_ID
        statuses = {} if sandbox else self.repository.get_action_statuses(scan_id)
        return build_action_plan(report, statuses, can_verify=not sandbox)

    def set_action_done(self, scan_id: str, category: ActionCategory, done: bool) -> ActionPlan | None:
        if scan_id == SANDBOX_SCAN_ID:
            raise SandboxReadOnlyError("The demo report is read-only.")
        if self.repository.get(scan_id) is None:
            return None
        self.repository.set_action_done(scan_id, category, done)
        return self.get_action_plan(scan_id)

    async def verify_actions(
        self, scan_id: str, categories: list[ActionCategory] | None
    ) -> VerifyResponse | None:
        """Re-run the free technical audit against the live site and record the results.

        Only the deterministic site checks are repeated (no AI engine calls, no cost).
        If the page itself can't be fetched nothing is recorded: the auditor would score
        an unreachable robots.txt as "nothing blocked", which must never read as fixed.
        """
        if scan_id == SANDBOX_SCAN_ID:
            raise SandboxReadOnlyError("Verify checks a live site; the demo site isn't real.")
        report = self.repository.get(scan_id)
        if report is None:
            return None

        plan_categories = [item.category for item in build_action_plan(report, {}, True).items]
        wanted = [c for c in (categories or plan_categories) if c in plan_categories]

        live_audit = await audit_website(
            url=report.url,
            timeout_seconds=self.settings.http_timeout_seconds,
            check_js_diff=False,
        )
        checked_at = datetime.now(UTC).isoformat()
        fetch_error = live_audit.render_check.fetch_error
        results: list[VerifyResult] = []

        if not fetch_error:
            before = {c.category: c.earned for c in report.technical_audit.score_breakdown}
            live = {c.category: c for c in live_audit.score_breakdown}
            for category in wanted:
                component = live[category]
                self.repository.save_action_verification(scan_id, component, checked_at)
                results.append(
                    VerifyResult(category=category, before=before.get(category, 0), after=component)
                )

        plan = self.get_action_plan(scan_id)
        assert plan is not None  # report exists, checked above
        return VerifyResponse(
            plan=plan, results=results, fetch_error=fetch_error, checked_at=checked_at
        )
