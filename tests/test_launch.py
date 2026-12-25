"""Local production paths. No external payments, email or AI requests."""
import hashlib
import hmac
import json
import sqlite3
import time
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.services import billing


@pytest.fixture()
def account(tmp_path):
    settings = Settings(environment="prod", auth_secret="x" * 48, database_path=str(tmp_path / "db"),
                        stripe_secret_key="fake", stripe_webhook_secret="test",
                        stripe_prices={"growth_year": "price_growth", "starter_month": "price_starter"},
                        app_base_url="https://site.example")
    with (patch("app.api.dependencies.get_settings", return_value=settings),
          patch("app.main.get_settings", return_value=settings),
          TestClient(create_app()) as client):
        reg = client.post("/api/auth/register", json={"email": "user@example.org", "name": "Test",
                                                       "password": "only-in-tests"}).json()
        client.headers["Authorization"] = f"Bearer {reg['access_token']}"
        yield client, client.app.state.repository, reg["user"]["id"]


def notify(client, kind="customer.subscription.updated", stamp=None, customer="cus_1"):
    body = json.dumps({"type": kind, "data": {"object": {"customer": customer}}}).encode()
    stamp = stamp or int(time.time())
    sig = hmac.new(b"test", str(stamp).encode() + b"." + body, hashlib.sha256).hexdigest()
    return client.post("/api/billing/webhook", content=body,
                       headers={"Stripe-Signature": f"t={stamp},v1=old,v1={sig}"})


def price(growth=True):
    return {"id": "price_growth" if growth else "price_starter", "currency": "usd", "active": True,
            "unit_amount": 142800 if growth else 4900, "recurring": {"interval": "year" if growth else "month"}}


def test_checkout_and_subscription_lifecycle(account):
    client, repo, uid = account
    checkout = {"plan_tier": "growth", "annual": True}
    with patch.object(billing, "stripe", side_effect=[price(), {"id": "cus_1"}, {"url": "checkout"}]) as api:
        assert client.post("/api/billing/checkout", json=checkout).json()["checkout_url"] == "checkout"
        data = api.call_args.kwargs["data"]
        assert data["customer"] == "cus_1" and data["line_items[0][price]"] == "price_growth"
        assert data["success_url"].startswith("https://site.example/")
    sub = {"status": "active", "items": {"data": [{"price": price()}]}, "cancel_at_period_end": True}
    with patch.object(billing, "stripe", return_value={"has_more": False, "data": [sub]}):
        for status, kind, expected in [
            ("active", "checkout.session.completed", "growth"),
            ("past_due", "invoice.payment_failed", "free"),
            ("active", "invoice.paid", "growth"),
            ("active", "customer.subscription.updated", "starter"),
            ("canceled", "customer.subscription.deleted", "free"),
            ("canceled", "checkout.session.completed", "free"),
        ]:
            if expected == "starter":
                sub["items"]["data"][0]["price"] = price(False)
            sub["status"] = status
            assert notify(client, kind).status_code == 200
            assert repo.get_user_by_id(uid)["plan_tier"] == expected
            if status == "past_due":
                with patch.object(billing, "stripe", return_value={"url": "portal"}) as portal:
                    assert client.post("/api/billing/checkout", json=checkout).json()["checkout_url"] == "portal"
                    assert portal.call_args.args[1] == "billing_portal/sessions"
    assert not repo.get_user_by_id(uid)["subscription_open"]


def test_billing_ignores_unknown_customers_and_rejects_bad_events(account):
    client, repo, uid = account
    with patch.object(billing, "stripe") as api:
        assert notify(client, stamp=int(time.time()) - 600).status_code == 400
        assert client.post("/api/billing/webhook", content=b"{}").status_code == 400
        assert notify(client, customer="unknown").status_code == 200
        api.assert_not_called()
        api.return_value = {**price(), "unit_amount": 1}
        assert client.post("/api/billing/checkout", json={"plan_tier": "growth", "annual": True}).status_code == 503
        assert not repo.get_user_by_id(uid)["stripe_customer_id"]


def test_aggregate_counts(account):
    client, repo, _ = account
    for page in ["home", "home", "signup"]:
        assert client.post(f"/api/visits/{page}").status_code == 204
    assert client.post("/api/visits/registration").status_code == 422
    with sqlite3.connect(repo.db_path) as db:
        assert dict(db.execute("SELECT event,total FROM daily_counts")) == {"home": 2, "signup": 1, "registration": 1}


def test_restore_and_preserve_database(account, tmp_path):
    from pathlib import Path
    from app.maintenance import snapshot
    from app.repositories import SQLiteScanRepository

    _, repo, uid = account
    backup, recovered = tmp_path / "backup.db", tmp_path / "restored.db"
    snapshot(Path(repo.db_path), backup)
    repo.update_user_plan(uid, "agency")
    snapshot(backup, recovered)
    assert SQLiteScanRepository(str(recovered)).get_user_by_id(uid)["plan_tier"] == "free"
    with pytest.raises(FileExistsError):
        snapshot(backup, Path(repo.db_path))
    assert repo.get_user_by_id(uid)["plan_tier"] == "agency"


async def test_daily_schedule_after_downgrade(account):
    from datetime import UTC, datetime, timedelta
    from app.services.scheduler import run_due_schedules

    _, repo, uid = account
    repo.create_schedule("daily", uid, "https://example.org", "Example", cadence="daily")
    with patch("app.services.scheduler.ScanService.execute_scan") as run:
        assert await run_due_schedules(Settings(), repo, now=datetime.now(UTC) + timedelta(days=2)) == 0
        run.assert_not_called()


def test_smtp_reset_through_local_inbox(account):
    import socketserver
    import threading
    from email import policy
    from email.parser import BytesParser
    from urllib.parse import parse_qs, urlparse
    from app.api.dependencies import get_app_settings

    messages = []

    class Inbox(socketserver.StreamRequestHandler):
        def handle(self):
            self.connection.settimeout(5)
            self.wfile.write(b"220 localhost\r\n")
            while line := self.rfile.readline():
                if line.startswith(b"QUIT") or line.startswith(b"quit"):
                    self.wfile.write(b"221 goodbye\r\n")
                    return
                if line.strip().lower() == b"data":
                    self.wfile.write(b"354 go ahead\r\n")
                    lines = []
                    while (part := self.rfile.readline()) and part != b".\r\n":
                        lines.append(part)
                    messages.append(b"".join(lines))
                self.wfile.write(b"250 OK\r\n")

    client, _, _ = account
    with socketserver.TCPServer(("127.0.0.1", 0), Inbox) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            settings = get_app_settings()
            settings.smtp_host = "127.0.0.1"
            settings.smtp_port = server.server_address[1]
            settings.smtp_use_tls = False
            settings.resend_api_key = settings.smtp_user = settings.smtp_password = ""
            settings.email_from = "Test <test@example.org>"
            response = client.post("/api/auth/forgot-password", json={"email": "user@example.org"})
            assert response.json()["reset_token"] is None
        finally:
            server.shutdown()
            thread.join()
    msg = BytesParser(policy=policy.default).parsebytes(messages[0])
    assert msg["To"] == "user@example.org"
    link = next(line for line in msg.get_body(("plain",)).get_content().splitlines() if line.startswith("https://"))
    assert link.startswith("https://site.example/forgot-password?")
    payload = {"token": parse_qs(urlparse(link).query)["token"][0], "new_password": "new-local-password"}
    assert client.post("/api/auth/reset-password", json=payload).status_code == 200
    assert client.post("/api/auth/reset-password", json=payload).status_code == 400


def test_beta_preflight():
    from deploy.preflight import issues

    config = Settings(environment="prod", auth_secret="z" * 48, app_base_url="https://site.example",
                      email_from="test@site.example", smtp_host="smtp.example", gemini_api_key="mock",
                      stripe_secret_key="", stripe_webhook_secret="", stripe_prices={})
    assert not list(issues(config, "help@site.example", False))
    assert list(issues(config, "help@site.example", True))
    config.gemini_api_key = ""
    assert any("GEMINI" in issue for issue in issues(config, "help@site.example", False))
