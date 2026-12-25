"""Tests for scheduled scan runner and opt-in public scorecard sharing."""

from datetime import UTC, datetime, timedelta
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.core.auth import hash_password
from app.core.config import Settings
from app.main import create_app
from app.models import CrawlerRuleStatus, LlmsTxtCheck, TechnicalAuditResult
from app.repositories import SQLiteScanRepository
from app.services.auditor import analyze_html_document
from app.services.scheduler import run_due_schedules


def _mock_audit() -> TechnicalAuditResult:
    html = "<html><head><title>Acme</title></head><body><h1>Acme</h1><p>$29/mo</p></body></html>"
    render, schema, af, ctx = analyze_html_document(html, "https://acme.dev/")
    return TechnicalAuditResult(
        readiness_score=70,
        render_check=render,
        crawler_statuses=[
            CrawlerRuleStatus(
                bot_name="OAI-SearchBot",
                owner="OpenAI Search",
                status="allowed",
                matched_rule="Allow: /",
            )
        ],
        llms_txt=LlmsTxtCheck(exists=True, url="https://acme.dev/llms.txt", line_count=10),
        schema_check=schema,
        answer_first=af,
        findings=[],
        extracted_context=ctx,
    )


async def test_scheduler_runs_due_schedules_and_respects_quota(tmp_path: Path) -> None:
    db_file = tmp_path / "sched.db"
    repo = SQLiteScanRepository(str(db_file))
    settings = Settings(gemini_api_key="", database_path=str(db_file))

    user = repo.create_user("usr_1", "owner@acme.dev", "Owner", hash_password("password123"))
    sched = repo.create_schedule("sch_1", user["id"], "https://acme.dev", "Acme", cadence="weekly")

    # Future check: not due yet
    now = datetime.now(UTC)
    assert await run_due_schedules(settings, repo, now=now) == 0

    # Inject time 8 days ahead: due now!
    future = now + timedelta(days=8)
    with patch("app.services.scan_service.audit_website", new=AsyncMock(return_value=_mock_audit())):
        ran = await run_due_schedules(settings, repo, now=future)
    assert ran == 1
    assert repo.get_monthly_usage(user["id"]) == 1
    assert len(repo.list_recent_for_user(user["id"])) == 1

    # Next run advanced by 7 days, so running again at `future` does not double-run
    with patch("app.services.scan_service.audit_website", new=AsyncMock(return_value=_mock_audit())):
        assert await run_due_schedules(settings, repo, now=future) == 0

    # Quota exhausted: free tier limit is 5 scans; exhaust it and schedule should skip without running
    for _ in range(4):
        repo.increment_usage(user["id"], probes=3)
    much_later = future + timedelta(days=8)
    with patch("app.services.scan_service.audit_website", new=AsyncMock(return_value=_mock_audit())):
        assert await run_due_schedules(settings, repo, now=much_later) == 0
    assert len(repo.list_recent_for_user(user["id"])) == 1
    assert sched["id"] == "sch_1"


def test_opt_in_public_scorecard_sharing(tmp_path: Path) -> None:
    db_file = tmp_path / "share.db"
    test_settings = Settings(gemini_api_key="", database_path=str(db_file), auth_secret="test-secret")

    with (
        patch("app.api.dependencies.get_settings", return_value=test_settings),
        patch("app.main.get_settings", return_value=test_settings),
        patch("app.services.scan_service.audit_website", new=AsyncMock(return_value=_mock_audit())),
    ):
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(app)

        tok_a = client.post(
            "/api/auth/register",
            json={"email": "a@acme.dev", "password": "strongpassword123"},
        ).json()["access_token"]
        tok_b = client.post(
            "/api/auth/register",
            json={"email": "b@acme.dev", "password": "strongpassword123"},
        ).json()["access_token"]

        scan = client.post(
            "/api/scan",
            headers={"Authorization": f"Bearer {tok_a}"},
            json={"url": "https://acme.dev", "brand_name": "Acme", "engines": ["gemini"], "allow_demo_fallback": True},
        )
        assert scan.status_code == 200
        scan_id = scan.json()["id"]

        # Private by default
        assert client.get(f"/api/scans/{scan_id}/public").status_code == 404
        # User B cannot share User A's scan (returns 404 to avoid leaking existence)
        assert client.post(f"/api/scans/{scan_id}/share", headers={"Authorization": f"Bearer {tok_b}"}).status_code == 404
        # User A opts in
        assert client.post(f"/api/scans/{scan_id}/share", headers={"Authorization": f"Bearer {tok_a}"}).status_code == 200
        pub = client.get(f"/api/scans/{scan_id}/public")
        assert pub.status_code == 200
        card = pub.json()
        assert card["brand_name"] == "Acme"

        # Simulated answers never appear on the public page
        assert card["visibility_measured"] is False
        assert card["engines"] == {}
        assert card["visibility_score"] is None and card["overall_score"] is None
        assert card["headline_label"] == "Site readiness"
        assert card["headline_score"] == card["readiness_score"]
        # Breakdown and teaser fixes (titles only, no code)
        assert [a["category"] for a in card["areas"]] == ["crawlers", "rendering", "schema", "llms_txt", "content"]
        assert 0 < len(card["top_fixes"]) <= 3
        assert set(card["top_fixes"][0]) == {"title", "effort", "readiness_points"}
        gains = [f["readiness_points"] for f in card["top_fixes"]]
        assert gains == sorted(gains, reverse=True)

        # Once answers are real, the engine and the blended Overall appear
        repo = app.state.repository
        report = repo.get(scan_id)
        for p in report.visibility.prompt_results:
            p.mode = "gemini_grounded"
        report.visibility.visibility_score = 40
        repo.save(report)
        live = client.get(f"/api/scans/{scan_id}/public").json()
        assert live["visibility_measured"] is True
        assert set(live["engines"]) == {"gemini"}
        assert live["headline_label"] == "Overall score"
        assert live["headline_score"] == live["overall_score"] == report.overall_score

        share = f"/api/scans/{scan_id}/share"
        owner = {"Authorization": f"Bearer {tok_a}"}
        assert client.get(share, headers=owner).json()["is_public"]
        assert client.delete(share, headers={"Authorization": f"Bearer {tok_b}"}).status_code == 404
        assert not client.delete(share, headers=owner).json()["is_public"]
        assert client.get(f"/api/scans/{scan_id}/public").status_code == 404
        assert client.get(f"/api/scans/{scan_id}", headers=owner).status_code == 200


async def test_schedules_require_auth_ownership_and_cleanup_unowned(tmp_path: Path) -> None:
    db_file = tmp_path / "sched_auth.db"
    test_settings = Settings(gemini_api_key="", database_path=str(db_file), auth_secret="test-secret")
    repo = SQLiteScanRepository(str(db_file))

    with (
        patch("app.api.dependencies.get_settings", return_value=test_settings),
        patch("app.main.get_settings", return_value=test_settings),
    ):
        app = create_app()
        app.state.repository = repo
        client = TestClient(app)

        # Signed-out callers cannot list, create, or delete schedules
        assert client.get("/api/schedules").status_code == 401
        unauth_create = client.post(
            "/api/schedules",
            json={"url": "acme.dev", "brand_name": "Acme", "cadence": "weekly"},
        )
        assert unauth_create.status_code == 401
        assert client.delete("/api/schedules/sch_missing").status_code == 401

        tok_a = client.post(
            "/api/auth/register",
            json={"email": "owner-a@acme.dev", "password": "strongpassword123"},
        ).json()["access_token"]
        tok_b = client.post(
            "/api/auth/register",
            json={"email": "owner-b@acme.dev", "password": "strongpassword123"},
        ).json()["access_token"]

        # Authenticated user creates schedule (normalized URL)
        created = client.post(
            "/api/schedules",
            headers={"Authorization": f"Bearer {tok_a}"},
            json={"url": "acme.dev", "brand_name": "Acme", "cadence": "weekly"},
        )
        assert created.status_code == 201
        sched = created.json()
        assert sched["user_id"].startswith("usr_")
        assert sched["url"] == "https://acme.dev"

        # Free user cannot create daily or exceed max_brands (1)
        daily_denied = client.post(
            "/api/schedules",
            headers={"Authorization": f"Bearer {tok_a}"},
            json={"url": "acme2.dev", "brand_name": "Acme 2", "cadence": "daily"},
        )
        assert daily_denied.status_code == 402
        extra_denied = client.post(
            "/api/schedules",
            headers={"Authorization": f"Bearer {tok_a}"},
            json={"url": "acme2.dev", "brand_name": "Acme 2", "cadence": "weekly"},
        )
        assert extra_denied.status_code == 402

        # User B cannot delete User A's schedule
        assert (
            client.delete(
                f"/api/schedules/{sched['id']}",
                headers={"Authorization": f"Bearer {tok_b}"},
            ).status_code
            == 404
        )

    # Scheduler skips & deletes unowned schedules (`user_id=''`) without executing a scan
    repo_orphan = SQLiteScanRepository(str(tmp_path / "orphan.db"))
    repo_orphan.create_schedule("sch_unowned", "", "https://evil.example", "Evil", cadence="weekly")
    past = datetime.now(UTC) + timedelta(days=8)
    with patch("app.services.scan_service.audit_website", new=AsyncMock(return_value=_mock_audit())) as mock_audit:
        ran = await run_due_schedules(test_settings, repo_orphan, now=past)
    assert ran == 0
    assert mock_audit.await_count == 0
    assert repo_orphan.list_due_schedules((past + timedelta(days=30)).isoformat()) == []

    # Reopening repo runs migration deleting empty user_id rows
    repo_orphan.create_schedule("sch_legacy", "", "https://legacy.example", "Legacy", cadence="weekly")
    reloaded = SQLiteScanRepository(str(tmp_path / "orphan.db"))
    assert reloaded.list_due_schedules((past + timedelta(days=30)).isoformat()) == []
