"""Action plan + live Verify: ordering, persistence, and the unreachable-site guard."""

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app
from app.models import CrawlerRuleStatus, LlmsTxtCheck, RenderCheck, TechnicalAuditResult
from app.repositories import SQLiteScanRepository
from app.services.auditor import analyze_html_document, score_technical_readiness

HTML = """
<html><head><title>Kova CRM</title></head>
<body><h1>Kova CRM</h1><h2>How much does Kova CRM cost?</h2>
<p>Kova CRM is $29 per user/month for remote sales teams.</p></body></html>
"""


def _audit(*, gptbot_blocked: bool, llms_live: bool, fetch_error: str | None = None) -> TechnicalAuditResult:
    render, schema, af, ctx = analyze_html_document(HTML, "https://kovacrm.com/")
    if fetch_error:
        render = RenderCheck(final_url="https://kovacrm.com/", fetch_error=fetch_error)
    bots = [
        CrawlerRuleStatus(
            bot_name="OAI-SearchBot",
            owner="OpenAI · search results",
            status="blocked" if gptbot_blocked else "allowed",
            matched_rule="User-agent: OAI-SearchBot -> Disallow: /" if gptbot_blocked else "",
            purpose="search",
        ),
        CrawlerRuleStatus(bot_name="PerplexityBot", owner="Perplexity", status="allowed", purpose="search"),
    ]
    llms = LlmsTxtCheck(
        exists=llms_live, url="https://kovacrm.com/llms.txt", line_count=8 if llms_live else 0, has_links=llms_live
    )
    score, findings = score_technical_readiness(render, bots, llms, schema, af)
    return TechnicalAuditResult(
        readiness_score=score,
        render_check=render,
        crawler_statuses=bots,
        llms_txt=llms,
        schema_check=schema,
        answer_first=af,
        findings=findings,
        extracted_context=ctx,
    )


@contextmanager
def _client(tmp_path: Path, audit_mock: AsyncMock) -> Iterator[TestClient]:
    db_file = tmp_path / "actions.db"
    settings = Settings(gemini_api_key="", database_path=str(db_file))
    with (
        patch("app.api.dependencies.get_settings", return_value=settings),
        patch("app.main.get_settings", return_value=settings),
        patch("app.services.scan_service.audit_website", new=audit_mock),
    ):
        get_settings.cache_clear()
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        yield TestClient(app)


def _scan(client: TestClient) -> str:
    resp = client.post(
        "/api/scan",
        json={"url": "kovacrm.com", "brand_name": "Kova CRM", "engines": ["gemini"], "allow_demo_fallback": True},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["id"]


def test_sandbox_plan_is_ordered_and_read_only(tmp_path: Path) -> None:
    with _client(tmp_path, AsyncMock()) as client:
        plan = client.get("/api/scans/kova-sandbox/actions").json()
        assert plan["can_verify"] is False
        points = [i["readiness_points"] for i in plan["items"]]
        assert points == sorted(points, reverse=True)
        assert plan["items"][0]["category"] in {"schema", "content"}
        schema_item = next(i for i in plan["items"] if i["category"] == "schema")
        assert set(schema_item["fix_keys"]) == {"json_ld_faq", "json_ld_product_or_app"}

        assert client.patch("/api/scans/kova-sandbox/actions/llms_txt", json={"done": True}).status_code == 409
        assert client.post("/api/scans/kova-sandbox/actions/verify", json={}).status_code == 409


def test_verify_records_live_improvement_and_persists(tmp_path: Path) -> None:
    audit_mock = AsyncMock(return_value=_audit(gptbot_blocked=True, llms_live=False))
    with _client(tmp_path, audit_mock) as client:
        scan_id = _scan(client)
        before = client.get(f"/api/scans/{scan_id}/actions").json()
        categories = {i["category"] for i in before["items"]}
        assert {"crawlers", "llms_txt"} <= categories
        assert all(i["status"] == "todo" for i in before["items"])

        # The user fixes robots.txt and publishes /llms.txt; the live site now reflects that.
        audit_mock.return_value = _audit(gptbot_blocked=False, llms_live=True)
        resp = client.post(f"/api/scans/{scan_id}/actions/verify", json={})
        assert resp.status_code == 200
        body = resp.json()
        assert body["fetch_error"] is None
        by_cat = {r["category"]: r for r in body["results"]}
        assert by_cat["llms_txt"]["before"] == 0 and by_cat["llms_txt"]["after"]["earned"] == 5
        assert by_cat["crawlers"]["after"]["earned"] == 20

        plan = client.get(f"/api/scans/{scan_id}/actions").json()  # persisted, not just returned
        status = {i["category"]: i["status"] for i in plan["items"]}
        assert status["llms_txt"] == "verified" and status["crawlers"] == "verified"
        assert by_cat["crawlers"]["before"] == 8
        assert plan["verified_readiness_score"] == before["readiness_score"] + 5 + 12
        assert plan["estimated_overall_score"] > plan["overall_score"]

        other = next(c for c in categories if c not in {"llms_txt", "crawlers"})
        marked = client.patch(f"/api/scans/{scan_id}/actions/{other}", json={"done": True}).json()
        assert next(i for i in marked["items"] if i["category"] == other)["status"] == "done"


def test_verify_against_unreachable_site_records_nothing(tmp_path: Path) -> None:
    audit_mock = AsyncMock(return_value=_audit(gptbot_blocked=True, llms_live=False))
    with _client(tmp_path, audit_mock) as client:
        scan_id = _scan(client)
        # Unreachable page: robots.txt would also look "unblocked"; that must not count as fixed.
        audit_mock.return_value = _audit(gptbot_blocked=False, llms_live=False, fetch_error="ConnectTimeout")
        body = client.post(f"/api/scans/{scan_id}/actions/verify", json={}).json()
        assert body["fetch_error"] == "ConnectTimeout"
        assert body["results"] == []
        assert all(i["status"] == "todo" and i["verified"] is None for i in body["plan"]["items"])
        assert body["plan"]["verified_readiness_score"] == body["plan"]["readiness_score"]


def test_deleting_scan_clears_action_progress(tmp_path: Path) -> None:
    audit_mock = AsyncMock(return_value=_audit(gptbot_blocked=True, llms_live=False))
    with _client(tmp_path, audit_mock) as client:
        scan_id = _scan(client)
        client.patch(f"/api/scans/{scan_id}/actions/crawlers", json={"done": True})
        repo: SQLiteScanRepository = client.app.state.repository  # type: ignore[attr-defined]
        assert repo.get_action_statuses(scan_id)
        assert client.delete(f"/api/scans/{scan_id}").status_code == 204
        assert repo.get_action_statuses(scan_id) == {}
