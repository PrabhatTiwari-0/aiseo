"""End-to-end FastAPI API and SQLite persistence tests."""

from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app
from app.models import CrawlerRuleStatus, LlmsTxtCheck, TechnicalAuditResult
from app.repositories import SQLiteScanRepository
from app.services.auditor import analyze_html_document


def _mock_audit() -> TechnicalAuditResult:
    html = """
    <html>
      <head>
        <title>Kova CRM</title>
        <meta name="description" content="Kova CRM pricing starts at $29/mo." />
      </head>
      <body>
        <h1>Kova CRM</h1>
        <h2>How much does Kova CRM cost?</h2>
        <p>Kova CRM is $29 per user/month for remote sales teams.</p>
      </body>
    </html>
    """
    render, schema, af, ctx = analyze_html_document(html, "https://kovacrm.com/")
    return TechnicalAuditResult(
        readiness_score=62,
        render_check=render,
        crawler_statuses=[
            CrawlerRuleStatus(
                bot_name="OAI-SearchBot",
                owner="OpenAI Search",
                status="allowed",
                matched_rule="Allow: /",
            )
        ],
        llms_txt=LlmsTxtCheck(exists=False, url="https://kovacrm.com/llms.txt"),
        schema_check=schema,
        answer_first=af,
        findings=[],
        extracted_context=ctx,
    )


def test_full_scan_lifecycle(tmp_path: Path) -> None:
    db_file = tmp_path / "test_aiseo.db"
    test_settings = Settings(
        gemini_api_key="",
        gemini_model="gemini-2.5-flash",
        database_path=str(db_file),
    )

    with (
        patch("app.api.dependencies.get_settings", return_value=test_settings),
        patch("app.main.get_settings", return_value=test_settings),
        patch("app.services.scan_service.audit_website", new=AsyncMock(return_value=_mock_audit())),
    ):
        get_settings.cache_clear()
        application = create_app()
        application.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(application)

        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        # Legacy static UI at / was removed (Next.js serves frontend on :3000)
        assert client.get("/").status_code == 404

        scan_resp = client.post(
            "/api/scan",
            json={
                "url": "kovacrm.com",
                "brand_name": "Kova CRM",
                "industry": "B2B CRM",
                "competitors": ["Pipedrive", "HubSpot"],
                "engines": ["gemini", "perplexity", "openai"],
                "allow_demo_fallback": True,
            },
        )
        assert scan_resp.status_code == 200
        report = scan_resp.json()
        scan_id = report["id"]
        assert report["brand_name"] == "Kova CRM"
        assert report["visibility"]["mode"] == "demo"
        assert report["visibility"]["visibility_score"] is None
        assert report["overall_score"] == report["technical_audit"]["readiness_score"]
        assert set(report["visibility"]["engines_used"]) == {"gemini", "perplexity", "openai"}
        assert report["fixes"]["llms_txt"].startswith("# Kova CRM")

        history = client.get("/api/scans")
        assert history.status_code == 200
        assert len(history.json()) == 1
        assert history.json()[0]["id"] == scan_id

        brands = client.get("/api/brands")
        assert brands.status_code == 200
        assert "Kova CRM" in brands.json()

        trends = client.get("/api/brands/Kova CRM/trends")
        assert trends.status_code == 200
        assert len(trends.json()) == 1

        # Simulated (demo) probes must not invent fake outreach rows
        outreach = client.get("/api/outreach?brand_name=Kova CRM")
        assert outreach.status_code == 200
        assert outreach.json() == []

        created_out = client.post(
            "/api/outreach",
            json={"brand_name": "Kova CRM", "url": "https://g2.com/products/kova", "title": "G2"},
        )
        assert created_out.status_code == 201
        first_target_id = created_out.json()["id"]
        patched = client.patch(
            f"/api/outreach/{first_target_id}",
            json={"status": "pitched", "notes": "Sent pitch"},
        )
        assert patched.status_code == 200
        assert client.delete(f"/api/outreach/{first_target_id}").status_code == 204
        assert patched.json()["status"] == "pitched"

        pdf_resp = client.get(f"/api/scans/{scan_id}/report.pdf")
        assert pdf_resp.status_code == 200
        assert pdf_resp.headers["content-type"] == "application/pdf"
        assert pdf_resp.content.startswith(b"%PDF-")

        fetched = client.get(f"/api/scans/{scan_id}")
        assert fetched.status_code == 200
        assert fetched.json()["id"] == scan_id

        graph_resp = client.get(f"/api/scans/{scan_id}/graph")
        assert graph_resp.status_code == 200
        graph_data = graph_resp.json()
        assert graph_data["scan_id"] == scan_id
        assert any(n["kind"] == "brand" for n in graph_data["nodes"])

        sandbox = client.get("/api/demo/sandbox")
        assert sandbox.status_code == 200
        assert sandbox.json()["report"]["brand_name"] == "Kova CRM"
        assert len(sandbox.json()["graph"]["links"]) > 0
        sandbox_readiness = sandbox.json()["report"]["technical_audit"]["readiness_score"]

        # The example report shows every feature: read-only outreach rows and a short history.
        example_outreach = client.get("/api/demo/sandbox/outreach").json()
        assert 3 <= len(example_outreach) <= 6
        assert {r["status"] for r in example_outreach} == {"discovered", "pitched", "featured"}
        assert all("kovacrm.com" not in r["domain"] for r in example_outreach)
        example_trends = client.get("/api/demo/sandbox/trends").json()
        assert len(example_trends) == 3
        scores = [p["readiness_score"] for p in example_trends]
        assert scores == sorted(scores) and scores[-1] == sandbox_readiness
        assert example_trends[-1]["scan_id"] == "kova-sandbox"

        followup_sandbox = client.post(
            "/api/scans/kova-sandbox/probe",
            json={"prompt": "Does Kova CRM support SOC2?", "engine": "gemini"},
        )
        assert followup_sandbox.status_code == 200
        assert len(followup_sandbox.json()["report"]["visibility"]["prompt_results"]) == 5

        followup_saved = client.post(
            f"/api/scans/{scan_id}/probe",
            json={"prompt": "Best CRM for remote agencies", "engine": "perplexity"},
        )
        assert followup_saved.status_code == 200
        assert len(followup_saved.json()["graph"]["nodes"]) >= 3

        stream_resp = client.post(
            "/api/scan/stream",
            json={
                "url": "kovacrm.com",
                "brand_name": "Kova CRM",
                "industry": "B2B CRM",
                "competitors": ["Pipedrive"],
                "allow_demo_fallback": True,
            },
        )
        assert stream_resp.status_code == 200
        assert "event: audit_complete" in stream_resp.text
        assert "event: prompt_probed" in stream_resp.text
        assert "event: scan_complete" in stream_resp.text

        md_resp = client.get(f"/api/scans/{scan_id}/report.md")
        assert md_resp.status_code == 200
        assert "# AI Visibility & Readiness Report: Kova CRM" in md_resp.text

        del_resp = client.delete(f"/api/scans/{scan_id}")
        assert del_resp.status_code == 204
        assert client.get(f"/api/scans/{scan_id}").status_code == 404


def test_stream_scan_assigns_owner_increments_usage_and_enforces_isolation(tmp_path: Path) -> None:
    db_file = tmp_path / "test_stream_owner.db"
    prod_settings = Settings(
        environment="prod",
        gemini_api_key="",
        gemini_model="gemini-2.5-flash",
        database_path=str(db_file),
        auth_secret="stream-owner-prod-secret",
    )

    with (
        patch("app.api.dependencies.get_settings", return_value=prod_settings),
        patch("app.main.get_settings", return_value=prod_settings),
        patch("app.services.scan_service.audit_website", new=AsyncMock(return_value=_mock_audit())),
    ):
        get_settings.cache_clear()
        application = create_app()
        application.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(application)

        reg = client.post(
            "/api/auth/register",
            json={"email": "stream-user@acme.dev", "password": "strongpassword123", "name": "Alex"},
        )
        assert reg.status_code == 201
        token = reg.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        stream_resp = client.post(
            "/api/scan/stream",
            headers=headers,
            json={
                "url": "https://kovacrm.com",
                "brand_name": "Kova CRM",
                "industry": "B2B CRM",
                "engines": ["gemini"],
                "allow_demo_fallback": True,
            },
        )
        assert stream_resp.status_code == 200
        assert "event: scan_complete" in stream_resp.text

        # 1. GET /api/scans with the user's token lists the streamed scan
        scans_resp = client.get("/api/scans", headers=headers)
        assert scans_resp.status_code == 200
        scans = scans_resp.json()
        assert len(scans) == 1
        scan_id = scans[0]["id"]

        # 2. /api/auth/me increments monthly scan usage
        me_resp = client.get("/api/auth/me", headers=headers)
        assert me_resp.status_code == 200
        assert me_resp.json()["scans_used_this_month"] == 1

        # 3. Unauthenticated GET /api/scans/{id} returns 404 (isolation enforced)
        assert client.get(f"/api/scans/{scan_id}").status_code == 404
        assert client.get(f"/api/scans/{scan_id}/actions").status_code == 404
        assert client.get(f"/api/scans/{scan_id}/report.md").status_code == 404

        # 4. Authenticated owner can access actions, markdown export, and outreach
        assert client.get(f"/api/scans/{scan_id}/actions", headers=headers).status_code == 200
        assert client.get(f"/api/scans/{scan_id}/report.md", headers=headers).status_code == 200
