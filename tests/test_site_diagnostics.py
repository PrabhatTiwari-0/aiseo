import socket
from unittest.mock import AsyncMock, patch
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.api.dependencies import require_current_user
from app.repositories import SQLiteScanRepository
from app.services.graph import build_kova_sandbox_report
from app.services.site_crawl import clean, crawl, fetch


async def test_discovery_scope_and_link_outcomes():
    host = "https://docs.example"
    pages = {
        "/robots.txt": (200, "User-agent: *\nDisallow: /excluded\n"),
        "/sitemap.xml": (200, "<sitemapindex><sitemap><loc>/pages.xml</loc></sitemap></sitemapindex>"),
        "/pages.xml": (200, "<urlset><url><loc>/orphan</loc></url></urlset>"),
        "/": (
            200,
            """<a href="/gone">Old post</a><a href="/gone#id">Old</a>
          <a href="/excluded">No</a><a href="/move">Moved</a>
          <a href="/private">Private</a><a href="/loop">Loop</a>
          <a href="/redirect">Elsewhere</a><a href="https://other.example/link">External</a>""",
        ),
        "/gone": (410, ""),
        "/private": (403, ""),
        "/orphan": (200, "<a href='/gone'>Other</a>"),
        "/ok": (200, "<title>Good</title><h1>Landing page</h1>"),
    }
    requests = []

    async def fake(url):
        assert url.startswith(host + "/")
        path = url[len(host) :]
        requests.append(path)
        if path in {"/loop", "/move", "/redirect"}:
            dest = {"/loop": "/loop", "/move": "/ok", "/redirect": "http://127.0.0.1/"}[path]
            return 301, {"location": dest}, b"", 1, 2
        code, text = pages[path]
        return code, {"content-type": "text/html"}, text.encode(), 50, 75

    results = await crawl(host, 25, request=fake, interval=0)
    assert requests.count("/gone") == 1 and "/excluded" not in requests
    assert "/orphan" in requests
    assert sum(link["state"] == "missing" for link in results["links"]) == 2
    assert {p["state"] for p in results["pages"]} >= {
        "restricted",
        "missing",
        "loop",
        "redirected",
        "excluded",
        "redirect outside scope",
    }
    assert next(p for p in results["pages"] if p["state"] == "redirected")["title"] == "Good"
    short = await crawl(host, 1, request=fake, interval=0)
    assert len(short["pages"]) == 1 and short["notices"]


async def test_external_opt_in_and_robots():
    async def fake(url):
        if url.endswith("robots.txt"):
            return 404, {}, b"", 1, 2
        if url == "https://other.example/":
            return 404, {}, b"", 1, 2
        return 200, {"content-type": "text/html"}, b'<a href="https://other.example/">Broken</a>', 1, 2

    result = await crawl("https://test.example/", 10, True, request=fake, interval=0)
    assert result["links"][0]["state"] == "missing"
    assert result["checked"] == 2


async def test_fetch_blocks_local_and_mixed_dns():
    assert not clean("https://test.example", "file:///test")
    assert not clean("https://test.example", "https://user@host.example")
    assert not clean("https://test.example", "http://test.example:9000")
    with pytest.raises(ValueError):
        await fetch("http://127.0.0.1/")
    with patch(
        "asyncio.base_events.BaseEventLoop.getaddrinfo",
        new=AsyncMock(
            return_value=[
                (socket.AF_INET, 1, 6, "", ("8.8.8.8", 0)),
                (socket.AF_INET, 1, 6, "", ("10.0.0.1", 0)),
            ]
        ),
    ):
        with pytest.raises(ValueError):
            await fetch("https://test.example/")


def test_owner_monitor_and_delete(tmp_path):
    repo = SQLiteScanRepository(str(tmp_path / "test.db"))
    report = build_kova_sandbox_report().model_copy(update={"id": "test"})
    repo.save(report)
    repo.assign_scan_owner("test", "owner")
    app = create_app()
    app.state.repository = repo
    app.dependency_overrides[require_current_user] = lambda: {"id": "owner"}
    client = TestClient(app)
    path = "/api/scans/test"
    assert client.post(path + "/crawl", json={"limit": 999}).status_code == 422
    token = client.post(path + "/monitor").json()["token"]
    target = "/api/vitals/" + token
    assert "on" in client.get(target + ".js").text
    headers = {"origin": "https://kovacrm.com"}
    for value in range(1, 5):
        body = dict(name="LCP", value=value, id=str(value), device="mobile")
        assert client.post(target, headers=headers, json=body).status_code == 204
    assert client.post(target, headers=headers, json=body).status_code == 204
    assert client.post(target, json=body).status_code == 404
    assert client.get(path + "/diagnostics").json()["metrics"]["mobile.LCP"] == {"n": 4, "p75": 3}
    app.dependency_overrides[require_current_user] = lambda: {"id": "wrong"}
    assert client.get(path + "/diagnostics").status_code == 404
    assert client.post(path + "/crawl", json={}).status_code == 404
    app.dependency_overrides[require_current_user] = lambda: {"id": "owner"}
    client.delete(path + "/monitor")
    assert client.get(target + ".js").status_code == 404
    assert client.get(path + "/diagnostics").json()["metrics"] == {}
    repo.delete("test")
    assert client.get(path + "/diagnostics").status_code == 404


async def test_subpage_includes_home_and_skips_invalid_map():
    async def fake(url):
        if url.endswith("/robots.txt"):
            return 200, {}, b"Sitemap: https://test.example/bad.xml", 1, 2
        if url.endswith("/bad.xml"):
            return 200, {}, b"<bad", 1, 2
        if url.endswith("/sitemap.xml"):
            return 200, {}, b"<urlset><url><loc>/other</loc></url></urlset>", 1, 2
        return 200, {"content-type": "text/html"}, b"<title>Page</title>", 1, 2

    result = await crawl("https://test.example/about", 10, request=fake, interval=0)
    assert [p["url"] for p in result["pages"]] == [
        "https://test.example/about",
        "https://test.example/",
        "https://test.example/other",
    ]
    assert result["notices"]
