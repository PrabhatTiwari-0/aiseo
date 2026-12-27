import asyncio
import json
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.api.dependencies import require_current_user
from app.core.config import Settings
from app.main import create_app
from app.models.audit import PageCheck
from app.repositories import SQLiteScanRepository
from app.services.graph import build_kova_sandbox_report
from app.services.monitoring import compare, record_crawl
from app.services.scheduler import run_due_schedules

URL = "https://example.org/"
NOW = datetime(2026, 1, 1, tzinfo=UTC)


def report(i, score=76, url=URL, flag=False):
    r = build_kova_sandbox_report().model_copy(deep=True)
    r.id = f"check-{i}"
    r.created_at = (NOW + timedelta(days=i)).isoformat()
    r.url = url
    r.technical_audit.readiness_score = score
    render = r.technical_audit.render_check
    render.final_url = url
    render.status_code = 200
    render.fetch_error = None
    render.page_checks = [
        PageCheck(
            label="Page title", area="Search", state="review" if flag else "found", detail="Title"
        )
    ]
    return r


def snapshot(i, state="ok", ms=200, flag=False):
    return dict(
        at=1000 + i,
        checked=2,
        discovered=2,
        notices=[],
        limit=25,
        links=[dict(target=URL + "help", state=state, source=URL)],
        pages=[
            dict(
                url=URL,
                state="ok",
                first_ms=ms,
                passes=[] if flag else ["Search · Page title"],
                issues=[{"area": "Search", "label": "Page title"}] if flag else [],
            )
        ],
    )


@pytest.fixture
def setup(tmp_path):
    repo = SQLiteScanRepository(str(tmp_path / "monitor.db"))
    repo.create_user("me", "user@example.org", "Me", "unused")
    app = create_app()
    app.state.repository = repo
    app.dependency_overrides[require_current_user] = lambda: {"id": "me", "plan_tier": "free"}
    return repo, TestClient(app)


def save(repo, r, user="me"):
    repo.save(r)
    repo.assign_scan_owner(r.id, user)


def test_page_comparison_scoping_alerts_and_recovery(setup):
    repo, c = setup
    save(repo, report(1, url=URL.rstrip("/")))
    save(repo, report(2, 60, flag=True))
    save(repo, report(3, 10, url=URL + "pricing"))
    save(repo, report(4, 2, url=URL + "?other"))
    save(repo, report(5, 15), "other")
    path = "/api/scans/check-1/changes"
    d = c.get(path).json()
    assert [h["scan_id"] for h in d["history"]] == ["check-2", "check-1"]
    assert d["changes"]["worse"] == [dict(label="Search · Page title", detail="")]
    alert = c.get("/api/monitoring/alerts").json()[0]
    assert "76 to 60" in alert["alert"]
    ack = f"/api/monitoring/alerts/{alert['id']}/seen"
    assert c.get("/api/scans/check-5/changes").status_code == 404
    assert c.get(path + "?before=99999").status_code == 404
    assert c.get(path + "?before=" + str(d["after"])).status_code == 400
    c.app.dependency_overrides[require_current_user] = lambda: {"id": "other"}
    assert c.get(path).status_code == 404 and c.put(ack).status_code == 404
    assert c.get("/api/monitoring/alerts").json() == []
    c.app.dependency_overrides[require_current_user] = lambda: {"id": "me"}
    assert c.put(ack).status_code == 200
    save(repo, report(6))
    assert c.get(path).json()["changes"]["better"]
    assert not c.get(path, params={"before": d["before"]}).json()["changes"]["better"]
    assert c.get("/api/monitoring/alerts").json() == []
    repo.delete("check-2")
    assert len(c.get(path).json()["history"]) == 2


def test_repeated_crawl_unknowns_and_slow_threshold(setup):
    repo, c = setup
    save(repo, report(1))
    path = "/api/scans/check-1/changes?kind=crawl"
    with repo._connect() as db:
        record_crawl(db, "check-1", snapshot(1))
        record_crawl(db, "check-1", snapshot(2, "missing", 1400, True))
    data = c.get(path).json()
    assert len(data["changes"]["worse"]) == 3
    with repo._connect() as db:
        record_crawl(db, "check-1", snapshot(3, "restricted", 1350, True))
    diff = c.get(path).json()["changes"]
    assert diff["unknown"] and diff["remaining"] and not diff["better"]
    with repo._connect() as db:
        record_crawl(db, "check-1", snapshot(4))
    selected = c.get(path + "&before=" + str(data["after"])).json()
    assert len(selected["changes"]["better"]) == 3
    assert len(c.get("/api/monitoring/alerts").json()) == 1
    assert c.get("/api/scans/check-1/changes?after=" + str(data["after"])).status_code == 404
    repo.delete("check-1")
    assert not c.get("/api/monitoring/alerts").json()


def test_new_unchecked_and_missing_are_distinct():
    old = dict(targets={"old": ["missing", ""], "slow": ["ok", ""]}, pages={"slow": [980, []]})
    now = dict(targets={"new": ["missing", ""], "slow": ["ok", ""]}, pages={"slow": [1020, []]})
    diff = compare("crawl", old, now)
    assert len(diff["new"]) == len(diff["unknown"]) == 1
    assert not diff["better"] and not diff["worse"]


def test_import_existing_scans_crawls_and_retention(setup):
    repo, c = setup
    save(repo, report(1))
    with repo._connect() as db:
        db.execute("DROP TABLE observations")
        db.execute(
            "INSERT INTO diagnostics(scan_id,result) VALUES(?,?)", ("check-1", json.dumps(snapshot(1)))
        )
    repo = SQLiteScanRepository(repo.db_path)
    repo = SQLiteScanRepository(repo.db_path)
    with repo._connect() as db:
        assert db.execute("SELECT COUNT(*) FROM observations").fetchone()[0] == 2
        for i in range(2, 31):
            record_crawl(db, "check-1", snapshot(i))
    assert len(c.get("/api/scans/check-1/changes?kind=crawl").json()["history"]) == 26


async def test_weekly_no_keys_and_concurrent_workers(setup):
    repo, c = setup
    save(repo, report(1))
    with repo._connect() as db:
        record_crawl(db, "check-1", snapshot(1))
    repo.create_schedule("job", "me", URL, "Example", monitor_crawl=True)
    settings = Settings(database_path=repo.db_path, gemini_api_key="", smtp_host="test.invalid")
    new = report(2, 50, flag=True)

    async def execute(_):
        await asyncio.sleep(0.01)
        repo.save(new)
        return new

    repo.set_digest("job", "me", True)
    due = datetime.now(UTC) + timedelta(days=8)
    with (
        patch("app.services.scheduler.ScanService.execute_scan", side_effect=execute),
        patch(
            "app.services.scheduler.crawl", new=AsyncMock(return_value=snapshot(2, "missing"))
        ) as run,
        patch("app.services.scheduler.send_digest", new=AsyncMock(return_value=True)) as send,
    ):
        assert (
            sum(
                await asyncio.gather(
                    run_due_schedules(settings, repo, due), run_due_schedules(settings, repo, due)
                )
            )
            == 1
        )
        run.assert_awaited_once_with(URL, 25)
        assert "76 to 50" in send.call_args.args[-1]
        assert "Crawl" in send.call_args.args[-1]
        assert len(c.get("/api/monitoring/alerts").json()) == 2
        assert repo.get_monthly_usage("me") == 1
        assert c.get("/api/scans/check-2/diagnostics").json()["report"]["checked"] == 2
        assert not repo.claim_schedule(
            dict(repo.list_schedules("me")[0], next_run_at=NOW.isoformat()), due
        )
    assert c.put("/api/schedules/job/crawl?enabled=false").is_success
    assert repo.list_schedules("me")[0]["monitor_crawl"] == ""
    c.app.dependency_overrides[require_current_user] = lambda: {"id": "someone-else"}
    assert c.put("/api/schedules/job/crawl?enabled=true").status_code == 404


async def test_failed_run_advances_once_and_does_not_consume_quota(setup):
    repo, _ = setup
    repo.create_schedule("job", "me", URL, "Example")
    settings = Settings(database_path=repo.db_path)
    due = datetime.now(UTC) + timedelta(days=8)
    with patch("app.services.scheduler.ScanService.execute_scan", side_effect=TimeoutError()) as run:
        assert await run_due_schedules(settings, repo, due) == 0
        assert await run_due_schedules(settings, repo, due) == 0
        assert run.call_count == 1
    assert repo.list_schedules("me")[0]["last_result"] == "check failed"
    assert repo.get_monthly_usage("me") == 0


def test_changed_title_is_not_a_regression_and_errors_cannot_confirm_fixes(setup):
    repo, client = setup
    first = report(1)
    first.technical_audit.render_check.meta_title = "Original"
    save(repo, first)
    next_report = report(2)
    next_report.technical_audit.render_check.meta_title = "Updated"
    save(repo, next_report)
    path = "/api/scans/check-2/changes"
    diff = client.get(path).json()["changes"]
    assert diff["changed"] == [{"label": "Page title", "detail": "Original → Updated"}]
    assert client.get("/api/monitoring/alerts").json() == []
    failed = report(3, score=0)
    failed.technical_audit.render_check.fetch_error = "Timed out"
    save(repo, failed)
    diff = client.get(path).json()["changes"]
    assert diff["unknown"] and not diff["better"] and not diff["worse"]
    assert "could not be checked" in client.get("/api/monitoring/alerts").json()[0]["alert"]


def test_schedule_creation_opt_in_and_duplicate_guard(setup):
    repo, client = setup
    body = dict(url=URL, brand_name="Example", cadence="weekly", monitor_crawl=True)
    with patch("app.api.routes._ensure_public_url", new=AsyncMock()):
        res = client.post("/api/schedules", json=body)
        assert res.status_code == 201 and res.json()["monitor_crawl"] == "yes"
        assert client.post("/api/schedules", json={**body, "url": URL.rstrip("/")}).status_code == 409
    assert len(repo.list_schedules("me")) == 1


async def test_digest_is_escaped_and_links_to_private_changes():
    from app.services.mailer import send_digest

    with patch("app.services.mailer._deliver", new=AsyncMock(return_value=True)) as deliver:
        await send_digest(Settings(), "local@example.org", "Sample", 73, "80", "abc", "Two <changes>")
        text, html = deliver.call_args.args[-2:]
        assert "tab=trends" in text and "-7" in text and "Two &lt;changes&gt;" in html


def test_sites_and_tracking(setup):
    repo, c = setup
    save(repo, report(1, flag=True))
    save(repo, report(2, url=URL + "pricing"))
    save(repo, report(3, url="https://another.example/"))
    save(repo, report(4), "other")
    sites = c.get("/api/sites").json()
    assert [s["scan"] for s in sites] == ["check-3", "check-2", "check-1"]
    path = "/api/sites/check-1/fixes"
    def title():
        return next(i for i in c.get(path).json() if i["label"] == "Search · Page title")

    issue = title()
    data = dict(observation=issue["observation"], issue=issue["key"], status="working")
    assert c.put("/api/sites/check-4/fixes", json=data).status_code == 404
    assert c.put("/api/sites/check-2/fixes", json=data).status_code == 409
    assert c.put(path, json=data).status_code == 200
    save(repo, report(5, flag=True))
    assert title()["status"] == "working"
    assert c.put(path, json=data).status_code == 409
    data.update(observation=title()["observation"], status="pending")
    assert c.put(path, json=data).status_code == 200
    assert title()["status"] == "pending"
    assert c.put(path, json=data | {"status": "verified"}).status_code == 422
    save(repo, report(6, flag=True))
    assert title()["status"] == "open"
    save(repo, report(7, score=90))
    assert title()["status"] == "verified"
    assert c.get("/api/sites").json()[0]["previous"] == 76
    save(repo, report(8, flag=True))
    assert title()["returned"]
    assert title()["status"] == "open"


def test_crawl_tracker_only_explicit_pass(setup):
    repo, c = setup
    save(repo, report(1))
    path = "/api/sites/check-1/fixes"
    with repo._connect() as db:
        record_crawl(db, "check-1", snapshot(1, "missing", flag=True))
    def crawl_items():
        return [i for i in c.get(path).json() if i["kind"] == "crawl"]

    items = crawl_items()
    assert [i["status"] for i in items] == ["open", "open"]
    with repo._connect() as db:
        record_crawl(db, "check-1", snapshot(2) | {"pages": []})
    assert {i["status"] for i in crawl_items()} == {"verified", "unconfirmed"}
    result = snapshot(3)
    result["pages"][0]["passes"] = [items[0]["label"]]
    with repo._connect() as db:
        record_crawl(db, "check-1", result)
    assert all(i["status"] == "verified" for i in crawl_items())
