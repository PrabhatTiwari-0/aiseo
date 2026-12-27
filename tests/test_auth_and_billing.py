"""Tests for authentication, usage tracking, and tier-based pricing enforcement."""

from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.models import CrawlerRuleStatus, LlmsTxtCheck, TechnicalAuditResult
from app.repositories import SQLiteScanRepository
from app.services.auditor import analyze_html_document


def _mock_audit() -> TechnicalAuditResult:
    html = """
    <html>
      <head><title>Acme</title></head>
      <body><h1>Acme</h1><p>Acme costs $29/mo.</p></body>
    </html>
    """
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


def test_auth_lifecycle_and_tier_enforcement(tmp_path: Path) -> None:
    db_file = tmp_path / "auth_billing.db"
    test_settings = Settings(
        gemini_api_key="",
        database_path=str(db_file),
        auth_secret="test-secret-key",
    )

    with (
        patch("app.api.dependencies.get_settings", return_value=test_settings),
        patch("app.main.get_settings", return_value=test_settings),
        patch("app.services.scan_service.audit_website", new=AsyncMock(return_value=_mock_audit())),
    ):
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(app)

        # 1. Plans endpoint returns all 4 tiers
        plans_res = client.get("/api/billing/plans")
        assert plans_res.status_code == 200
        tiers = [p["tier"] for p in plans_res.json()["plans"]]
        assert tiers == ["free", "starter", "growth", "agency"]

        # 2. Register user on free tier
        reg = client.post(
            "/api/auth/register",
            json={"email": "founder@acme.dev", "password": "strongpassword123", "name": "Founder"},
        )
        assert reg.status_code == 201
        token = reg.json()["access_token"]
        assert reg.json()["user"]["plan_tier"] == "free"
        headers = {"Authorization": f"Bearer {token}"}

        # Duplicate email rejected
        dup = client.post(
            "/api/auth/register",
            json={"email": "founder@acme.dev", "password": "strongpassword123"},
        )
        assert dup.status_code == 409

        # 3. Free tier blocks OpenAI engine with 402 + required_plan
        blocked_scan = client.post(
            "/api/scan",
            headers=headers,
            json={
                "url": "https://acme.dev",
                "brand_name": "Acme",
                "engines": ["gemini", "openai"],
                "prompts": ["Best CRM"],
                "allow_demo_fallback": True,
            },
        )
        assert blocked_scan.status_code == 402
        assert blocked_scan.json()["required_plan"] == "growth"

        # 4. Free tier allows 1-engine Gemini scan and increments usage
        free_scan = client.post(
            "/api/scan",
            headers=headers,
            json={
                "url": "https://acme.dev",
                "brand_name": "Acme",
                "engines": ["gemini"],
                "prompts": ["Best CRM"],
                "allow_demo_fallback": True,
            },
        )
        assert free_scan.status_code == 200

        me = client.get("/api/auth/me", headers=headers)
        assert me.status_code == 200
        assert me.json()["scans_used_this_month"] == 1
        # Settings shows usage meters, so the profile carries every limit and its reset date.
        assert me.json()["monthly_probe_quota"] > 0
        assert me.json()["max_brands"] >= 1
        assert me.json()["scheduled_brands"] == 0
        assert me.json()["usage_resets_at"].endswith("-01")

        # 5. Upgrade to Growth unlocks OpenAI + JS diff
        up = client.post("/api/billing/upgrade", headers=headers, json={"plan_tier": "growth"})
        assert up.status_code == 200
        assert up.json()["plan_tier"] == "growth"

        growth_scan = client.post(
            "/api/scan",
            headers=headers,
            json={
                "url": "https://acme.dev",
                "brand_name": "Acme",
                "engines": ["gemini", "openai"],
                "prompts": ["Best CRM"],
                "allow_demo_fallback": True,
            },
        )
        assert growth_scan.status_code == 200


def test_ssrf_guard_blocks_private_and_metadata_urls() -> None:
    import pytest

    from app.services.auditor import validate_public_url

    for bad_url in (
        "http://localhost:8000",
        "http://127.0.0.1/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/internal",
        "http://100.100.100.200/latest/meta-data/",
        "http://100.64.0.1/",
        "http://[::ffff:127.0.0.1]/",
        "http://[::ffff:100.64.0.1]/",
        "http://[64:ff9b::7f00:1]/",
        "http://224.0.0.1/",
        "ftp://example.com",
    ):
        with pytest.raises(ValueError):
            validate_public_url(bad_url)

    # Public domain passes
    validate_public_url("https://example.com")


def test_stripe_webhook_verifies_signature_and_updates_tier(tmp_path: Path) -> None:
    import hashlib
    import hmac
    import json
    import time

    db_file = tmp_path / "stripe.db"
    test_settings = Settings(
        gemini_api_key="",
        database_path=str(db_file),
        auth_secret="test-secret-key",
        stripe_secret_key="sk_test",
        stripe_prices={"agency_month": "price_agency"},
        stripe_webhook_secret="whsec_test_123",
    )

    with (
        patch("app.api.dependencies.get_settings", return_value=test_settings),
        patch("app.main.get_settings", return_value=test_settings),
    ):
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(app)

        reg = client.post(
            "/api/auth/register",
            json={"email": "agency@acme.dev", "password": "strongpassword123"},
        )
        uid = reg.json()["user"]["id"]
        token = reg.json()["access_token"]

        app.state.repository.bind_customer(uid, "cus_agency")
        event_body = json.dumps(
            {
                "type": "checkout.session.completed",
                "data": {"object": {"customer": "cus_agency", "metadata": {"plan_tier": "starter"}}},
            }
        ).encode("utf-8")
        ts = str(int(time.time()))
        sig = hmac.new(b"whsec_test_123", f"{ts}.".encode("utf-8") + event_body, hashlib.sha256).hexdigest()

        price = {"id": "price_agency", "currency": "usd", "unit_amount": 29900,
                 "recurring": {"interval": "month"}}
        subscriptions = {"has_more": False, "data": [
            {"status": "active", "items": {"data": [{"price": price}]}}
        ]}
        with patch("app.services.billing.stripe", return_value=subscriptions):
            res = client.post(
                "/api/billing/webhook",
                content=event_body,
                headers={"Stripe-Signature": f"t={ts},v1={sig}"},
            )
        assert res.status_code == 200
        assert res.json() == {"received": True}

        me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.json()["plan_tier"] == "agency"


def test_multi_tenant_scan_isolation(tmp_path: Path) -> None:
    db_file = tmp_path / "tenant.db"
    test_settings = Settings(
        gemini_api_key="",
        database_path=str(db_file),
        auth_secret="test-secret-key",
    )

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
            json={"email": "usera@acme.dev", "password": "strongpassword123"},
        ).json()["access_token"]
        tok_b = client.post(
            "/api/auth/register",
            json={"email": "userb@acme.dev", "password": "strongpassword123"},
        ).json()["access_token"]

        scan_a = client.post(
            "/api/scan",
            headers={"Authorization": f"Bearer {tok_a}"},
            json={
                "url": "https://acme.dev",
                "brand_name": "Acme",
                "engines": ["gemini"],
                "prompts": ["Best CRM"],
                "allow_demo_fallback": True,
            },
        )
        assert scan_a.status_code == 200
        scan_id = scan_a.json()["id"]

        # User A sees their scan; User B sees empty list and gets 404 on direct fetch/side routes
        list_a = client.get("/api/scans", headers={"Authorization": f"Bearer {tok_a}"}).json()
        list_b = client.get("/api/scans", headers={"Authorization": f"Bearer {tok_b}"}).json()
        assert len(list_a) == 1
        assert len(list_b) == 0

        assert client.get(f"/api/scans/{scan_id}", headers={"Authorization": f"Bearer {tok_a}"}).status_code == 200
        for route in (
            f"/api/scans/{scan_id}",
            f"/api/scans/{scan_id}/graph",
            f"/api/scans/{scan_id}/actions",
            f"/api/scans/{scan_id}/report.md",
            f"/api/scans/{scan_id}/report.pdf",
        ):
            assert client.get(route, headers={"Authorization": f"Bearer {tok_b}"}).status_code == 404
            assert client.get(route).status_code == 404
        assert client.delete(f"/api/scans/{scan_id}", headers={"Authorization": f"Bearer {tok_b}"}).status_code == 404

        # Recurring scan schedule CRUD scoped to user A
        sch = client.post(
            "/api/schedules",
            headers={"Authorization": f"Bearer {tok_a}"},
            json={"url": "https://acme.dev", "brand_name": "Acme", "cadence": "weekly"},
        )
        assert sch.status_code == 201
        sch_id = sch.json()["id"]
        assert len(client.get("/api/schedules", headers={"Authorization": f"Bearer {tok_a}"}).json()) == 1
        assert len(client.get("/api/schedules", headers={"Authorization": f"Bearer {tok_b}"}).json()) == 0
        assert client.delete(f"/api/schedules/{sch_id}", headers={"Authorization": f"Bearer {tok_a}"}).status_code == 204


def test_probe_quota_and_byok_bypass() -> None:
    import pytest

    from app.core.entitlements import EntitlementError, validate_scan_request

    # Free tier blocks when probes_used + planned > 15
    with pytest.raises(EntitlementError) as exc_info:
        validate_scan_request(
            tier="free",
            engines=["gemini"],
            prompt_count=3,
            run_js_diff=False,
            scans_used_this_month=4,
            probes_used_this_month=14,
            has_byok=False,
        )
    assert exc_info.value.required_plan == "starter"

    # Growth tier bypasses monthly scan & probe quota when BYOK key is supplied
    validate_scan_request(
        tier="growth",
        engines=["gemini", "openai"],
        prompt_count=10,
        run_js_diff=True,
        scans_used_this_month=300,
        probes_used_this_month=500,
        has_byok=True,
    )


def test_prod_lockdown_billing_lists_and_default_secret(tmp_path: Path) -> None:
    import pytest

    db_file = tmp_path / "prod.db"
    prod_settings = Settings(
        environment="prod",
        gemini_api_key="",
        database_path=str(db_file),
        auth_secret="strong-prod-secret-xyz",
    )
    assert prod_settings.enforce_entitlements is True

    with (
        patch("app.api.dependencies.get_settings", return_value=prod_settings),
        patch("app.main.get_settings", return_value=prod_settings),
    ):
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(app)

        # Signed out in prod sees empty lists
        assert client.get("/api/scans").json() == []
        assert client.get("/api/brands").json() == []
        assert client.get("/api/outreach").json() == []

        # Direct /billing/upgrade is blocked in prod
        tok = client.post(
            "/api/auth/register",
            json={"email": "prod@acme.dev", "password": "strongpassword123"},
        ).json()["access_token"]
        up = client.post(
            "/api/billing/upgrade",
            headers={"Authorization": f"Bearer {tok}"},
            json={"plan_tier": "growth"},
        )
        assert up.status_code == 403

    # Lifespan refuses default, placeholder and short auth secrets in prod
    for bad_secret in (
        None,  # code default
        "change-me-to-a-long-random-secret",
        "paste-your-generated-secret-here",
        "short-but-not-a-placeholder",
        "",
    ):
        overrides = {} if bad_secret is None else {"auth_secret": bad_secret}
        bad_prod = Settings(environment="prod", database_path=str(db_file), **overrides)
        with patch("app.main.get_settings", return_value=bad_prod):
            with pytest.raises(RuntimeError, match="AUTH_SECRET"):
                with TestClient(create_app()):
                    pass

    # A long random secret starts fine; dev still starts with the built-in default
    good_prod = Settings(environment="prod", database_path=str(db_file), auth_secret="x" * 16 + "Q7v-9kLm2Rt8Zp4Wn")
    dev = Settings(environment="dev", database_path=str(db_file))
    for ok_settings in (good_prod, dev):
        with patch("app.main.get_settings", return_value=ok_settings):
            with TestClient(create_app()):
                pass


def test_prod_warns_when_entitlements_disabled(tmp_path: Path, caplog) -> None:
    from app.main import check_production_settings

    open_prod = Settings(
        environment="prod",
        database_path=str(tmp_path / "w.db"),
        auth_secret="a" * 40,
        enforce_entitlements=False,
    )
    with caplog.at_level("WARNING", logger="app.main"):
        check_production_settings(open_prod)
    assert "ENFORCE_ENTITLEMENTS is off" in caplog.text


def test_probe_preserves_ownership_and_anon_rate_limit_returns_429(tmp_path: Path) -> None:
    from app.api.routes import _ANON_IP_USAGE

    db_file = tmp_path / "n1n2.db"
    prod_settings = Settings(
        environment="prod",
        gemini_api_key="",
        database_path=str(db_file),
        auth_secret="strong-prod-secret-n1n2",
    )
    _ANON_IP_USAGE.clear()

    with (
        patch("app.api.dependencies.get_settings", return_value=prod_settings),
        patch("app.main.get_settings", return_value=prod_settings),
        patch("app.services.scan_service.audit_website", new=AsyncMock(return_value=_mock_audit())),
    ):
        app = create_app()
        repo = SQLiteScanRepository(str(db_file))
        app.state.repository = repo
        client = TestClient(app)

        tok_a = client.post(
            "/api/auth/register",
            json={"email": "owner-n1@acme.dev", "password": "strongpassword123"},
        ).json()["access_token"]
        tok_b = client.post(
            "/api/auth/register",
            json={"email": "other-n1@acme.dev", "password": "strongpassword123"},
        ).json()["access_token"]

        scan_resp = client.post(
            "/api/scan",
            headers={"Authorization": f"Bearer {tok_a}"},
            json={"url": "https://acme.dev", "brand_name": "Acme", "prompt_count": 3},
        )
        assert scan_resp.status_code == 200
        scan_id = scan_resp.json()["id"]

        # Owner probes their scan -> 200, and ownership is preserved
        probe_resp = client.post(
            f"/api/scans/{scan_id}/probe",
            headers={"Authorization": f"Bearer {tok_a}"},
            json={"prompt": "Best tool for Acme?"},
        )
        assert probe_resp.status_code == 200
        assert client.get(f"/api/scans/{scan_id}", headers={"Authorization": f"Bearer {tok_b}"}).status_code == 404
        assert client.get(f"/api/scans/{scan_id}").status_code == 404
        assert client.post(f"/api/scans/{scan_id}/probe", json={"prompt": "Steal scan?"}).status_code == 404

        # Signed-out scans stop after 5 and return 429 (not 502)
        for _ in range(5):
            r = client.post("/api/scan", json={"url": "https://acme.dev", "brand_name": "Acme", "prompt_count": 3})
            assert r.status_code == 200
        r6 = client.post("/api/scan", json={"url": "https://acme.dev", "brand_name": "Acme", "prompt_count": 3})
        assert r6.status_code == 429


def test_forgot_and_reset_password_single_use(tmp_path: Path) -> None:
    db_file = tmp_path / "reset_pw.db"
    dev_settings = Settings(gemini_api_key="", database_path=str(db_file), auth_secret="reset-test-secret", environment="dev")

    with (
        patch("app.api.dependencies.get_settings", return_value=dev_settings),
        patch("app.main.get_settings", return_value=dev_settings),
    ):
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(app)

        reg = client.post(
            "/api/auth/register",
            json={"email": "reset@acme.dev", "password": "oldpassword123", "name": "Alex"},
        )
        assert reg.status_code == 201

        forgot = client.post("/api/auth/forgot-password", json={"email": "reset@acme.dev"})
        assert forgot.status_code == 200
        reset_tok = forgot.json()["reset_token"]
        assert reset_tok

        # Reset token must not work as a Bearer access token
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {reset_tok}"}).status_code == 401

        # Reset password succeeds once
        done = client.post(
            "/api/auth/reset-password",
            json={"token": reset_tok, "new_password": "newpassword456"},
        )
        assert done.status_code == 200

        # Reusing the same reset token must fail
        reuse = client.post(
            "/api/auth/reset-password",
            json={"token": reset_tok, "new_password": "anotherpassword789"},
        )
        assert reuse.status_code == 400

        # Old password fails, new password succeeds
        assert client.post("/api/auth/login", json={"email": "reset@acme.dev", "password": "oldpassword123"}).status_code == 401
        assert client.post("/api/auth/login", json={"email": "reset@acme.dev", "password": "newpassword456"}).status_code == 200


def test_prod_reset_email_and_change_password_revokes_old_tokens(tmp_path: Path) -> None:
    db_file = tmp_path / "reset_prod.db"
    prod_settings = Settings(
        environment="prod",
        gemini_api_key="",
        database_path=str(db_file),
        auth_secret="prod-reset-secret-v2",
        app_base_url="https://app.aiseo.test",
    )
    sent_emails: list[tuple[str, str]] = []

    async def fake_mailer(to_email: str, reset_link: str, settings: Settings) -> bool:
        sent_emails.append((to_email, reset_link))
        return True

    with (
        patch("app.api.dependencies.get_settings", return_value=prod_settings),
        patch("app.main.get_settings", return_value=prod_settings),
        patch("app.api.routes.send_password_reset_email", side_effect=fake_mailer),
    ):
        app = create_app()
        app.state.repository = SQLiteScanRepository(str(db_file))
        client = TestClient(app)

        reg = client.post(
            "/api/auth/register",
            json={"email": "owner@acme.dev", "password": "firstpassword123", "name": "Sam"},
        )
        assert reg.status_code == 201
        old_token = reg.json()["access_token"]

        # Request reset in prod: reset_token is NOT exposed in response, but email link IS sent
        forgot = client.post("/api/auth/forgot-password", json={"email": "owner@acme.dev"})
        assert forgot.status_code == 200
        assert forgot.json()["reset_token"] is None
        assert len(sent_emails) == 1
        assert sent_emails[0][0] == "owner@acme.dev"
        assert sent_emails[0][1].startswith("https://app.aiseo.test/forgot-password?token=")

        # Change password while signed in -> invalidates old_token, returns fresh working token
        wrong = client.post(
            "/api/auth/change-password",
            headers={"Authorization": f"Bearer {old_token}"},
            json={"current_password": "wrongpassword", "new_password": "secondpassword456"},
        )
        assert wrong.status_code == 401

        changed = client.post(
            "/api/auth/change-password",
            headers={"Authorization": f"Bearer {old_token}"},
            json={"current_password": "firstpassword123", "new_password": "secondpassword456"},
        )
        assert changed.status_code == 200
        new_token = changed.json()["access_token"]
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code == 401
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200


def test_pdf_export_requires_growth_or_agency_plan(tmp_path: Path) -> None:
    db_file = tmp_path / "pdf_entitlements.db"
    prod_settings = Settings(
        environment="prod",
        gemini_api_key="",
        database_path=str(db_file),
        auth_secret="prod-pdf-secret-test",
    )

    with (
        patch("app.api.dependencies.get_settings", return_value=prod_settings),
        patch("app.main.get_settings", return_value=prod_settings),
        patch("app.services.scan_service.audit_website", new=AsyncMock(return_value=_mock_audit())),
    ):
        app = create_app()
        repo = SQLiteScanRepository(str(db_file))
        app.state.repository = repo
        client = TestClient(app)

        reg = client.post(
            "/api/auth/register",
            json={"email": "freeuser@acme.dev", "password": "strongpassword123"},
        )
        assert reg.status_code == 201
        tok = reg.json()["access_token"]
        user_id = reg.json()["user"]["id"]

        scan = client.post(
            "/api/scan",
            headers={"Authorization": f"Bearer {tok}"},
            json={"url": "https://acme.dev", "brand_name": "Acme", "engines": ["gemini"], "allow_demo_fallback": True},
        )
        assert scan.status_code == 200
        scan_id = scan.json()["id"]

        # Free user gets 402 on report.pdf and 200 on report.md
        pdf_free = client.get(f"/api/scans/{scan_id}/report.pdf", headers={"Authorization": f"Bearer {tok}"})
        assert pdf_free.status_code == 402
        assert pdf_free.json()["required_plan"] == "growth"

        md_free = client.get(f"/api/scans/{scan_id}/report.md", headers={"Authorization": f"Bearer {tok}"})
        assert md_free.status_code == 200

        # Example kova-sandbox remains downloadable as PDF
        assert client.get("/api/scans/kova-sandbox/report.pdf").status_code == 200

        # Growth user gets 200 on both
        repo.update_user_plan(user_id, "growth")
        pdf_growth = client.get(f"/api/scans/{scan_id}/report.pdf", headers={"Authorization": f"Bearer {tok}"})
        assert pdf_growth.status_code == 200
        md_growth = client.get(f"/api/scans/{scan_id}/report.md", headers={"Authorization": f"Bearer {tok}"})
        assert md_growth.status_code == 200

