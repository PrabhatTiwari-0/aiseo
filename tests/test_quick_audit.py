"""Tests for POST /api/audit/quick (shape, 15m cache, SSRF guard, IP rate limits)."""

from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.api import routes
from app.core.config import Settings
from app.main import create_app
from app.models import CrawlerRuleStatus, LlmsTxtCheck, TechnicalAuditResult
from app.repositories import SQLiteScanRepository
from app.services.auditor import analyze_html_document


def _mock_quick_audit() -> TechnicalAuditResult:
    html = """
    <html>
      <head><title>Acme Cloud</title></head>
      <body>
        <h1>Acme Cloud</h1>
        <p>Starter plan is $29/mo.</p>
      </body>
    </html>
    """
    render, schema, af, ctx = analyze_html_document(html, "https://acme.example.com/")
    return TechnicalAuditResult(
        readiness_score=62,
        render_check=render,
        crawler_statuses=[
            CrawlerRuleStatus(
                bot_name="GPTBot",
                owner="OpenAI",
                status="blocked",
                matched_rule="Disallow: /",
            ),
            CrawlerRuleStatus(
                bot_name="OAI-SearchBot",
                owner="OpenAI Search",
                status="allowed",
                matched_rule="Allow: /",
            ),
        ],
        llms_txt=LlmsTxtCheck(exists=False, url="https://acme.example.com/llms.txt"),
        schema_check=schema,
        answer_first=af,
        findings=[],
        extracted_context=ctx,
    )


def test_quick_audit_success_cache_ssrf_and_rate_limit(tmp_path: Path) -> None:
    routes._QUICK_AUDIT_CACHE.clear()
    routes._QUICK_AUDIT_WINDOW_HITS.clear()
    routes._QUICK_AUDIT_DAILY_HITS.clear()

    db_file = tmp_path / "quick.db"
    test_settings = Settings(gemini_api_key="", database_path=str(db_file))
    mock_auditor = AsyncMock(return_value=_mock_quick_audit())

    with (
        patch("app.api.dependencies.get_settings", return_value=test_settings),
        patch("app.main.get_settings", return_value=test_settings),
        patch("app.api.routes.validate_public_url", side_effect=lambda u: None if "127.0.0.1" not in u else (_ for _ in ()).throw(ValueError("Private IP blocked"))),
        patch("app.api.routes.audit_website", new=mock_auditor),
    ):
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(app)

        # 1. SSRF rejection
        bad = client.post("/api/audit/quick", json={"url": "http://127.0.0.1/admin"})
        assert bad.status_code == 400

        # 2. Success shape
        res1 = client.post("/api/audit/quick", json={"url": "acme.example.com"})
        assert res1.status_code == 200
        body = res1.json()
        assert body["readiness_score"] == 62
        assert body["has_llms_txt"] is False
        assert body["price_visible_in_html"] is True
        assert body["title"] == "Acme Cloud"
        assert body["h1"] == "Acme Cloud"
        assert len(body["score_breakdown"]) == 5
        assert all("code" in issue and issue["code"] for issue in body["top_issues"])
        assert any(b["name"] == "GPTBot" and b["allowed"] is False for b in body["bots"])

        # Does NOT save to DB
        assert client.get("/api/scans").json() == []

        # 3. Cached on repeat call (same page) and does NOT consume another rate-limit hit
        res2 = client.post("/api/audit/quick", json={"url": "https://acme.example.com/#top"})
        assert res2.status_code == 200
        assert mock_auditor.await_count == 1
        assert len(routes._QUICK_AUDIT_WINDOW_HITS["testclient"]) == 1

        pricing = client.post("/api/audit/quick", json={"url": "https://acme.example.com/pricing"})
        assert pricing.json()["url"].endswith("/pricing")
        assert mock_auditor.await_count == 2

        # 4. Rate limit: 5 distinct cache-miss checks allowed per 10m, 6th returns 429 with retry_after
        for idx in range(1, 4):
            assert client.post("/api/audit/quick", json={"url": f"https://rate{idx}.example.com"}).status_code == 200
        limited = client.post("/api/audit/quick", json={"url": "https://rate99.example.com"})
        assert limited.status_code == 429
        assert "retry_after" in limited.json()["detail"]

        # 5. Cache size is bounded at <= 1,000 origins (oldest-first eviction)
        sample_resp = res1.json()
        from app.models import QuickAuditResponse

        parsed_resp = QuickAuditResponse.model_validate(sample_resp)
        now = routes.time.time()
        for i in range(1100):
            routes._prune_quick_cache(now)
            routes._QUICK_AUDIT_CACHE[f"https://origin-{i}.test"] = (now, parsed_resp)
        assert len(routes._QUICK_AUDIT_CACHE) <= 1000

        # 5. Auto prompt discovery
        sug = client.post(
            "/api/prompts/suggest",
            json={"url": "https://acme.example.com", "brand_name": "Acme Cloud"},
        )
        assert sug.status_code == 200
        assert len(sug.json()["prompts"]) >= 3


def test_pricing_hallucination_detection() -> None:
    from app.models import PromptProbeResult
    from app.services.visibility import check_pricing_hallucination

    probe = PromptProbeResult(
        prompt="How much does Acme Cloud cost?",
        raw_answer="Acme Cloud starts at $99/mo for small teams.",
        brand_mentioned=True,
    )
    checked = check_pricing_hallucination(probe, "Acme Cloud", ["Starter plan is $29/mo."])
    assert "Pricing mismatch" in checked.accuracy_notes
    assert "$99" in checked.accuracy_notes

    accurate = PromptProbeResult(
        prompt="How much does Acme Cloud cost?",
        raw_answer="Acme Cloud starts at $29/mo for small teams.",
        brand_mentioned=True,
    )
    checked_ok = check_pricing_hallucination(accurate, "Acme Cloud", ["Starter plan is $29/mo."])
    assert checked_ok.accuracy_notes == ""

    inr_probe = PromptProbeResult(
        prompt="How much does Acme Cloud cost?",
        raw_answer="Acme Cloud costs ₹4999/mo in India.",
        brand_mentioned=True,
    )
    checked_inr = check_pricing_hallucination(inr_probe, "Acme Cloud", ["Starter plan is ₹2999/mo."])
    assert "₹4999" in checked_inr.accuracy_notes
    assert "$4999" not in checked_inr.accuracy_notes


def test_quick_audit_cf_connecting_ip_trust_flag(tmp_path: Path) -> None:
    from app.api import routes

    routes._QUICK_AUDIT_CACHE.clear()
    routes._QUICK_AUDIT_WINDOW_HITS.clear()
    routes._QUICK_AUDIT_DAILY_HITS.clear()

    db_file = tmp_path / "cf.db"
    mock_auditor = AsyncMock(return_value=_mock_quick_audit())

    # 1. trust_cf_connecting_ip=False: spoofed CF-Connecting-IP still shares client.host bucket
    untrusted_settings = Settings(gemini_api_key="", database_path=str(db_file), trust_cf_connecting_ip=False)
    with (
        patch("app.api.dependencies.get_settings", return_value=untrusted_settings),
        patch("app.main.get_settings", return_value=untrusted_settings),
        patch("app.api.routes.validate_public_url", return_value=None),
        patch("app.api.routes.audit_website", new=mock_auditor),
    ):
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(app)

        for i in range(5):
            r = client.post(
                "/api/audit/quick",
                headers={"CF-Connecting-IP": f"203.0.113.{i + 1}"},
                json={"url": f"https://site{i}.example.com"},
            )
            assert r.status_code == 200
        blocked = client.post(
            "/api/audit/quick",
            headers={"CF-Connecting-IP": "203.0.113.99"},
            json={"url": "https://site99.example.com"},
        )
        assert blocked.status_code == 429

    # 2. trust_cf_connecting_ip=True: distinct CF-Connecting-IP headers get separate buckets
    routes._QUICK_AUDIT_CACHE.clear()
    routes._QUICK_AUDIT_WINDOW_HITS.clear()
    routes._QUICK_AUDIT_DAILY_HITS.clear()

    trusted_settings = Settings(gemini_api_key="", database_path=str(db_file), trust_cf_connecting_ip=True)
    with (
        patch("app.api.dependencies.get_settings", return_value=trusted_settings),
        patch("app.main.get_settings", return_value=trusted_settings),
        patch("app.api.routes.validate_public_url", return_value=None),
        patch("app.api.routes.audit_website", new=mock_auditor),
    ):
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(app)

        for i in range(6):
            r = client.post(
                "/api/audit/quick",
                headers={"CF-Connecting-IP": f"198.51.100.{i + 10}"},
                json={"url": f"https://trusted{i}.example.com"},
            )
            assert r.status_code == 200


def test_quick_audit_blocks_cgnat_and_alibaba_metadata_urls(tmp_path: Path) -> None:
    db_file = tmp_path / "cgnat.db"
    test_settings = Settings(gemini_api_key="", database_path=str(db_file))
    with (
        patch("app.api.dependencies.get_settings", return_value=test_settings),
        patch("app.main.get_settings", return_value=test_settings),
    ):
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(app)

        for target in ("http://100.100.100.200/", "http://100.64.0.1/"):
            resp = client.post("/api/audit/quick", json={"url": target})
            assert resp.status_code == 400


def test_classify_fetch_failure_reason_codes() -> None:
    from app.api.routes import _classify_fetch_failure

    cases = [
        (403, "HTTP 403 returned for https://x.dev/", "blocked"),
        (429, "HTTP 429 returned for https://x.dev/", "blocked"),
        (503, "HTTP 503 returned for https://x.dev/", "blocked"),
        (404, "HTTP 404 returned for https://x.dev/", "not_found"),
        (500, "HTTP 500 returned for https://x.dev/", "server_error"),
        (None, "ConnectError: [Errno 8] nodename nor servname provided, or not known", "dns"),
        (None, "ConnectError: [Errno -2] Name or service not known", "dns"),
        (None, "ConnectTimeout: timed out", "timeout"),
        (None, "ReadTimeout: ", "timeout"),
        (None, "Too many redirects (exceeded 5 hops).", "redirects"),
        (None, "Redirected to a non-public address.", "redirects"),
        (None, "ConnectError: [SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed", "tls"),
        (None, "ConnectError: [Errno 61] Connection refused", "unreachable"),
    ]
    for status, err, expected in cases:
        assert _classify_fetch_failure(status, err) == {"reason": expected, "status": status}, err


def test_quick_audit_unreachable_site_returns_reason_code(tmp_path: Path) -> None:
    from unittest.mock import AsyncMock

    from app.models.audit import RenderCheck

    routes._QUICK_AUDIT_CACHE.clear()
    db_file = tmp_path / "reason.db"
    test_settings = Settings(gemini_api_key="", database_path=str(db_file))

    failed = AsyncMock()
    failed.return_value.render_check = RenderCheck(
        status_code=403, final_url="https://blocks-bots.dev/", fetch_error="HTTP 403 returned for https://blocks-bots.dev/"
    )
    with (
        patch("app.api.dependencies.get_settings", return_value=test_settings),
        patch("app.main.get_settings", return_value=test_settings),
        patch("app.api.routes._ensure_public_url", new=AsyncMock(return_value=None)),
        patch("app.api.routes.audit_website", new=failed),
    ):
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        resp = TestClient(app).post("/api/audit/quick", json={"url": "blocks-bots.dev"})
    assert resp.status_code == 502
    assert resp.json()["detail"] == {"reason": "blocked", "status": 403}
