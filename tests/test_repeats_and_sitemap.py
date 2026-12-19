"""Tests for asking each AI question several times, and for the sitemap check."""

from pathlib import Path

from app.core.config import Settings
from app.models import PromptProbeResult, TechnicalAuditResult
from app.repositories import SQLiteScanRepository
from app.services.auditor import analyze_html_document
from app.services.scan_service import ScanService
from app.services.visibility import (
    _compute_score_stats,
    mention_fraction,
    merge_repeated_probes,
)


def _probe(mentioned: bool, rank: int | None = None, error: str | None = None, answer: str = "") -> PromptProbeResult:
    return PromptProbeResult(
        prompt="Best CRM for small teams?",
        engine="gemini",
        mode="gemini_grounded",
        raw_answer=answer or ("Kova is great." if mentioned else "Try Acme."),
        brand_mentioned=mentioned,
        brand_rank=rank,
        error=error,
    )


def test_merge_majority_mentioned_keeps_best_ranked_answer() -> None:
    merged = merge_repeated_probes([_probe(True, 3), _probe(False), _probe(True, 1)])
    assert merged.brand_mentioned is True
    assert merged.brand_rank == 1
    assert (merged.runs, merged.mentioned_runs) == (3, 2)


def test_merge_minority_mention_reports_not_mentioned() -> None:
    merged = merge_repeated_probes([_probe(False), _probe(True, 1), _probe(False)])
    assert merged.brand_mentioned is False
    assert merged.brand_rank is None
    assert (merged.runs, merged.mentioned_runs) == (3, 1)


def test_merge_tie_counts_as_not_mentioned_and_skips_failed_asks() -> None:
    merged = merge_repeated_probes([_probe(True, 2), _probe(False, error="timeout"), _probe(False)])
    assert merged.brand_mentioned is False
    assert (merged.runs, merged.mentioned_runs) == (2, 1)


def test_merge_all_failed_returns_first_failure() -> None:
    merged = merge_repeated_probes([_probe(False, error="quota"), _probe(False, error="timeout")])
    assert merged.error == "quota"
    assert merged.runs == 1


def test_score_uses_share_of_answers_that_mention_the_brand() -> None:
    two_of_three = _probe(True, 1).model_copy(update={"runs": 3, "mentioned_runs": 2})
    assert mention_fraction(two_of_three) == 2 / 3
    score, mention_rate, _ = _compute_score_stats([two_of_three])
    assert mention_rate == 66.7
    # 2/3 of 70 for mentions + 2/3 of 30 for rank 1 = 66.7 -> 67
    assert score == 67
    # A single ask that mentions the brand is unchanged from before.
    assert _compute_score_stats([_probe(True, 1)])[0] == 100


class _CountingProvider:
    engine = "gemini"
    mode = "gemini_grounded"
    model_used = "fake-model"

    def __init__(self, outcomes: list[bool]) -> None:
        self.outcomes = outcomes
        self.asked: list[str] = []

    async def probe_prompts(self, prompts, brand_name, competitors, audit):  # noqa: ANN001
        self.asked.extend(prompts)
        return [_probe(m, 1 if m else None) for m in self.outcomes[: len(prompts)]]


def _audit() -> TechnicalAuditResult:
    render, schema, af, ctx = analyze_html_document("<html><body><p>Kova CRM</p></body></html>", "https://kova.test/")
    from app.models import LlmsTxtCheck

    return TechnicalAuditResult(
        readiness_score=50,
        render_check=render,
        llms_txt=LlmsTxtCheck(url="https://kova.test/llms.txt"),
        schema_check=schema,
        answer_first=af,
        extracted_context=ctx,
    )


async def test_scan_service_asks_each_question_three_times_and_caches_per_brand(tmp_path: Path) -> None:
    settings = Settings(database_path=str(tmp_path / "t.db"), visibility_repeats=3)
    service = ScanService(settings, SQLiteScanRepository(settings.database_path))
    provider = _CountingProvider([True, False, True])

    probe = await service._probe_with_cache(provider, "Best CRM?", "Kova", ["Acme"], _audit(), use_cache=True)
    assert len(provider.asked) == 3
    assert (probe.brand_mentioned, probe.runs, probe.mentioned_runs) == (True, 3, 2)

    # Same brand and question: served from cache, no new asks.
    await service._probe_with_cache(provider, "Best CRM?", "Kova", ["Acme"], _audit(), use_cache=True)
    assert len(provider.asked) == 3

    # A different brand asking the same question must not reuse Kova's parsed result.
    await service._probe_with_cache(provider, "Best CRM?", "Acme", ["Kova"], _audit(), use_cache=True)
    assert len(provider.asked) == 6


async def test_simulated_engine_is_asked_once(tmp_path: Path) -> None:
    settings = Settings(database_path=str(tmp_path / "t.db"), visibility_repeats=3)
    service = ScanService(settings, SQLiteScanRepository(settings.database_path))
    provider = _CountingProvider([False, False, False])
    provider.mode = "demo"
    probe = await service._probe_with_cache(provider, "Best CRM?", "Kova", [], _audit(), use_cache=False)
    assert len(provider.asked) == 1
    assert probe.runs == 1


# --- Sitemap check ---------------------------------------------------------------------

import gzip  # noqa: E402
from unittest.mock import AsyncMock, patch  # noqa: E402

import httpx  # noqa: E402

from app.models import SitemapCheck  # noqa: E402
from app.services.auditor import (  # noqa: E402
    analyze_sitemap,
    check_sitemap,
    sitemap_finding,
    sitemaps_listed_in_robots,
)

URLSET = (
    b'<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
    b"<url><loc>https://kova.test/</loc><lastmod>2026-12-01</lastmod></url>"
    b"<url><loc>https://kova.test/pricing</loc></url></urlset>"
)


def test_robots_sitemap_lines_any_case_and_relative() -> None:
    robots = "User-agent: *\nDisallow:\nSITEMAP: https://kova.test/a.xml\nsitemap:/b.xml\n"
    assert sitemaps_listed_in_robots(robots, "https://kova.test/") == [
        "https://kova.test/a.xml",
        "https://kova.test/b.xml",
    ]


def test_analyze_sitemap_plain_gzip_index_and_html() -> None:
    plain = analyze_sitemap(URLSET, "https://kova.test/sitemap.xml")
    assert (plain.exists, plain.url_count, plain.has_lastmod, plain.error) == (True, 2, True, None)
    assert analyze_sitemap(gzip.compress(URLSET), "u").url_count == 2
    index = analyze_sitemap(b"<sitemapindex><sitemap><loc>https://k/s1.xml</loc></sitemap></sitemapindex>", "u")
    assert index.is_index and index.url_count == 1
    assert analyze_sitemap(b"<html><body>Not found</body></html>", "u").error


def _client(handler) -> httpx.AsyncClient:  # noqa: ANN001
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


async def test_check_sitemap_prefers_robots_listing_then_default() -> None:
    seen: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.url.path)
        if request.url.path == "/custom-map.xml":
            return httpx.Response(200, content=URLSET)
        return httpx.Response(404)

    with patch("app.services.auditor.validate_public_url_async", new=AsyncMock(return_value=None)):
        async with _client(handler) as client:
            found = await check_sitemap(client, "https://kova.test", "Sitemap: https://kova.test/custom-map.xml")
            assert (found.source, found.listed_in_robots, found.url_count) == ("robots.txt", True, 2)
            assert seen == ["/custom-map.xml"]

            missing = await check_sitemap(client, "https://kova.test", "")
            assert missing.checked and not missing.exists
            assert sitemap_finding(missing).title == "No sitemap found"


async def test_check_sitemap_never_requests_private_addresses() -> None:
    seen: list[str] = []

    async def fake_validate(url: str) -> None:
        if "127.0.0.1" in url:
            raise ValueError("Non-public address")

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(str(request.url))
        if request.url.path == "/sitemap.xml":
            return httpx.Response(302, headers={"Location": "http://127.0.0.1/secret.xml"})
        return httpx.Response(404)

    with patch("app.services.auditor.validate_public_url_async", new=AsyncMock(side_effect=fake_validate)):
        async with _client(handler) as client:
            result = await check_sitemap(client, "https://kova.test", "Sitemap: http://127.0.0.1/map.xml")
    assert not any("127.0.0.1" in u for u in seen)
    assert not result.exists


def test_sitemap_finding_wording() -> None:
    good = SitemapCheck(checked=True, exists=True, url="https://kova.test/sitemap.xml", url_count=48,
                        listed_in_robots=True, has_lastmod=True)
    assert sitemap_finding(good).severity == "pass"
    assert "48 pages" in sitemap_finding(good).detail
    unlisted = good.model_copy(update={"listed_in_robots": False})
    assert sitemap_finding(unlisted).severity == "warning"
    assert "Sitemap: https://kova.test/sitemap.xml" in sitemap_finding(unlisted).recommendation
    broken = good.model_copy(update={"error": "This file isn't an XML sitemap."})
    assert sitemap_finding(broken).title == "Sitemap can't be read"
