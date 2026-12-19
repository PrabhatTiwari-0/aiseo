"""Tests for the deterministic Technical AI-Readiness Auditor."""

from app.services.auditor import analyze_html_document, parse_robots_txt


def test_parse_robots_txt_specific_override_and_blocks() -> None:
    robots = """
    User-agent: GPTBot
    Disallow: /

    User-agent: *
    Disallow: /

    User-agent: OAI-SearchBot
    Allow: /
    """
    statuses = {s.bot_name: s for s in parse_robots_txt(robots)}

    assert statuses["GPTBot"].status == "blocked"
    assert statuses["PerplexityBot"].status == "blocked"
    assert statuses["OAI-SearchBot"].status == "allowed"


def test_parse_robots_txt_empty_allows_all() -> None:
    statuses = parse_robots_txt("")
    assert all(s.status == "unspecified" for s in statuses)


def test_analyze_html_document_ssr_and_json_ld() -> None:
    body_words = " ".join(["CRM pipeline automation"] * 60)
    html = f"""
    <!doctype html>
    <html>
      <head>
        <title>Kova CRM — Lightweight CRM</title>
        <meta name="description" content="Kova CRM helps 10-person teams manage pipelines for $29/mo." />
        <script type="application/ld+json">
          {{
            "@context": "https://schema.org",
            "@graph": [
              {{"@type": "Organization", "name": "Kova CRM"}},
              {{"@type": "SoftwareApplication", "name": "Kova CRM"}},
              {{"@type": "FAQPage", "mainEntity": []}}
            ]
          }}
        </script>
      </head>
      <body>
        <h1>Kova CRM</h1>
        <h2>How much does Kova CRM cost?</h2>
        <p>Kova CRM costs $29 per user/month with unlimited contacts and 15-minute onboarding.</p>
        <h2>What makes Kova CRM different?</h2>
        <p>{body_words}</p>
        <table><tr><th>Plan</th><th>Price</th></tr><tr><td>Pro</td><td>$29/mo</td></tr></table>
        <a href="/pricing">Pricing</a>
      </body>
    </html>
    """
    render, schema, af, ctx = analyze_html_document(html, "https://kovacrm.com/")

    assert render.ssr_extractable is True
    assert render.detected_spa_shell is False
    assert set(schema.found_types) == {"Organization", "SoftwareApplication", "FAQPage"}
    assert schema.missing_recommended == []
    assert af.question_heading_ratio == 1.0
    assert af.table_count == 1
    assert af.has_pricing_signals is True
    assert ctx.internal_links == [{"title": "Pricing", "url": "https://kovacrm.com/pricing"}]


def test_analyze_html_document_detects_spa_shell() -> None:
    html = """
    <!doctype html>
    <html>
      <head><title>App</title></head>
      <body>
        <div id="root">Loading...</div>
        <script src="/bundle.js"></script>
      </body>
    </html>
    """
    render, schema, af, _ = analyze_html_document(html, "https://spa.example.com/")

    assert render.detected_spa_shell is True
    assert render.ssr_extractable is False
    assert af.word_count < 10
    assert schema.block_count == 0


def test_score_breakdown_sums_to_readiness_score() -> None:
    from app.models import AnswerFirstMetrics, CrawlerRuleStatus, LlmsTxtCheck, RenderCheck, SchemaCheck
    from app.services.auditor import readiness_components, score_technical_readiness

    inputs = {
        "render_check": RenderCheck(final_url="https://x.test", ssr_extractable=False),
        "crawler_statuses": [
            CrawlerRuleStatus(bot_name="GPTBot", owner="OpenAI", status="blocked"),
            CrawlerRuleStatus(bot_name="PerplexityBot", owner="Perplexity", status="allowed"),
        ],
        "llms_txt": LlmsTxtCheck(exists=True, url="https://x.test/llms.txt", has_links=False),
        "schema_check": SchemaCheck(found_types=["Organization"], block_count=1, missing_recommended=["FAQPage"]),
        "answer_first": AnswerFirstMetrics(word_count=90, list_count=1, avg_paragraph_words=30),
    }
    score, _ = score_technical_readiness(**inputs)
    components = readiness_components(**inputs)

    assert [c.category for c in components] == ["crawlers", "rendering", "schema", "llms_txt", "content"]
    assert sum(c.max_points for c in components) == 100
    assert sum(c.earned for c in components) == score
    assert all(0 <= c.earned <= c.max_points for c in components)


def test_saved_report_without_breakdown_is_backfilled() -> None:
    from app.models import ScanReport
    from app.services.graph import build_kova_sandbox_report

    data = build_kova_sandbox_report().model_dump()
    data["technical_audit"].pop("score_breakdown")  # shape of reports saved before the field existed
    report = ScanReport.model_validate(data)

    assert len(report.technical_audit.score_breakdown) == 5
    assert sum(c.earned for c in report.technical_audit.score_breakdown) == report.technical_audit.readiness_score


def test_sandbox_scores_are_internally_consistent() -> None:
    from app.services.graph import build_kova_sandbox_report
    from app.services.scoring import compute_overall_score

    report = build_kova_sandbox_report()
    audit = report.technical_audit
    assert audit.readiness_score == sum(c.earned for c in audit.score_breakdown)
    assert report.overall_score == compute_overall_score(
        audit.readiness_score, report.visibility.visibility_score
    )


def test_audit_blocks_ssrf_redirects_and_limits_hops() -> None:
    import asyncio
    from unittest.mock import AsyncMock, patch

    import httpx

    from app.services.auditor import audit_website

    seen_urls: list[str] = []

    async def fake_validate(u: str) -> None:
        if "127.0.0.1" in u or "169.254.169.254" in u:
            raise ValueError("Non-public address")

    def make_client_factory(handler):  # type: ignore[no-untyped-def]
        real_async_client = httpx.AsyncClient

        def factory(*args, **kwargs):  # type: ignore[no-untyped-def]
            kwargs["transport"] = httpx.MockTransport(handler)
            return real_async_client(*args, **kwargs)

        return factory

    # 1. Redirect to 127.0.0.1 is rejected before any internal request happens
    def redirect_to_loopback(request: httpx.Request) -> httpx.Response:
        seen_urls.append(str(request.url))
        if request.url.path in ("/robots.txt", "/llms.txt", "/sitemap.xml"):
            return httpx.Response(404)
        return httpx.Response(302, headers={"Location": "http://127.0.0.1/admin"})

    with (
        patch("app.services.auditor.validate_public_url_async", new=AsyncMock(side_effect=fake_validate)),
        patch("app.services.auditor.httpx.AsyncClient", side_effect=make_client_factory(redirect_to_loopback)),
    ):
        res = asyncio.run(audit_website("https://public.example.com/"))
        assert res.render_check.fetch_error is not None
        assert "non-public" in res.render_check.fetch_error.lower()
        assert not any("127.0.0.1" in u for u in seen_urls)

    # 2. Redirect to 169.254.169.254 metadata service is rejected
    seen_urls.clear()

    def redirect_to_metadata(request: httpx.Request) -> httpx.Response:
        seen_urls.append(str(request.url))
        if request.url.path in ("/robots.txt", "/llms.txt", "/sitemap.xml"):
            return httpx.Response(404)
        return httpx.Response(302, headers={"Location": "http://169.254.169.254/latest/meta-data/"})

    with (
        patch("app.services.auditor.validate_public_url_async", new=AsyncMock(side_effect=fake_validate)),
        patch("app.services.auditor.httpx.AsyncClient", side_effect=make_client_factory(redirect_to_metadata)),
    ):
        res = asyncio.run(audit_website("https://public.example.com/"))
        assert res.render_check.fetch_error is not None
        assert "non-public" in res.render_check.fetch_error.lower()
        assert not any("169.254.169.254" in u for u in seen_urls)

    # 3. 6-hop redirect chain stops with error
    def six_hop_redirect(request: httpx.Request) -> httpx.Response:
        if request.url.path in ("/robots.txt", "/llms.txt", "/sitemap.xml"):
            return httpx.Response(404)
        step = int(request.url.path.strip("/") or "0")
        return httpx.Response(302, headers={"Location": f"https://public.example.com/{step + 1}"})

    with (
        patch("app.services.auditor.validate_public_url_async", new=AsyncMock(return_value=None)),
        patch("app.services.auditor.httpx.AsyncClient", side_effect=make_client_factory(six_hop_redirect)),
    ):
        res = asyncio.run(audit_website("https://public.example.com/0"))
        assert res.render_check.fetch_error is not None
        assert "redirect" in res.render_check.fetch_error.lower()

    # 4. Normal 301 http:// -> https://www. works cleanly
    def normal_www_redirect(request: httpx.Request) -> httpx.Response:
        if request.url.path in ("/robots.txt", "/llms.txt", "/sitemap.xml"):
            return httpx.Response(404)
        if str(request.url) == "http://example.com/":
            return httpx.Response(301, headers={"Location": "https://www.example.com/"})
        return httpx.Response(200, text="<html><body><h1>Example Site</h1></body></html>")

    with (
        patch("app.services.auditor.validate_public_url_async", new=AsyncMock(return_value=None)),
        patch("app.services.auditor.httpx.AsyncClient", side_effect=make_client_factory(normal_www_redirect)),
    ):
        res = asyncio.run(audit_website("http://example.com/"))
        assert res.render_check.fetch_error is None
        assert res.render_check.final_url == "https://www.example.com/"


def test_search_vs_training_bots_and_rfc9309_paths() -> None:
    from app.models import AnswerFirstMetrics, LlmsTxtCheck, RenderCheck, SchemaCheck
    from app.services.auditor import (
        _match_best_rule,
        parse_robots_txt,
        readiness_components,
        score_technical_readiness,
    )
    from app.services.generators import generate_robots_txt_snippet

    full_render = RenderCheck(final_url="https://ok.test", ssr_extractable=True)
    full_schema = SchemaCheck(found_types=["Organization", "FAQPage", "SoftwareApplication"], block_count=1)
    full_llms = LlmsTxtCheck(exists=True, url="https://ok.test/llms.txt", has_links=True, line_count=8)
    full_af = AnswerFirstMetrics(
        word_count=500,
        question_headings=["What is OkTest?", "How does OkTest work?"],
        question_heading_ratio=0.5,
        table_count=1,
        list_count=2,
        avg_paragraph_words=35,
        has_pricing_signals=True,
        quotable_fact_count=3,
    )

    # 1. GPTBot only blocked -> 20/20 crawlers and pass finding noting training bots
    only_training = parse_robots_txt("User-agent: GPTBot\nDisallow: /")
    comp = {c.category: c for c in readiness_components(full_render, only_training, full_llms, full_schema, full_af)}
    assert comp["crawlers"].earned == 20
    score, findings = score_technical_readiness(full_render, only_training, full_llms, full_schema, full_af)
    crawler_finding = next(f for f in findings if f.category == "crawlers")
    assert crawler_finding.severity == "pass"
    assert "training" in crawler_finding.detail.lower()
    assert score == 100

    # 2. OAI-SearchBot blocked -> 17/20 crawlers and singular critical finding
    search_blocked = parse_robots_txt("User-agent: OAI-SearchBot\nDisallow: /")
    comp_search = {c.category: c for c in readiness_components(full_render, search_blocked, full_llms, full_schema, full_af)}
    assert comp_search["crawlers"].earned == 17
    _, findings_search = score_technical_readiness(full_render, search_blocked, full_llms, full_schema, full_af)
    sf = next(f for f in findings_search if f.category == "crawlers")
    assert sf.severity == "critical"
    assert sf.title == "1 AI search bot blocked in robots.txt"

    # 3. Googlebot & Bingbot blocked -> weighted score capped at <= 10/20 + critical finding
    google_blocked = parse_robots_txt("User-agent: Googlebot\nDisallow: /")
    comp_google = {c.category: c for c in readiness_components(full_render, google_blocked, full_llms, full_schema, full_af)}
    assert comp_google["crawlers"].earned <= 14
    assert comp_google["crawlers"].earned == 10
    _, findings_google = score_technical_readiness(full_render, google_blocked, full_llms, full_schema, full_af)
    gf = next(f for f in findings_google if f.category == "crawlers")
    assert gf.severity == "critical"
    assert gf.title == "1 AI search bot blocked in robots.txt"
    assert "Googlebot" in gf.detail

    bing_blocked = parse_robots_txt("User-agent: Bingbot\nDisallow: /")
    comp_bing = {c.category: c for c in readiness_components(full_render, bing_blocked, full_llms, full_schema, full_af)}
    assert comp_bing["crawlers"].earned <= 14
    assert comp_bing["crawlers"].earned == 10

    two_blocked = parse_robots_txt("User-agent: OAI-SearchBot\nDisallow: /\nUser-agent: PerplexityBot\nDisallow: /")
    _, findings_two = score_technical_readiness(full_render, two_blocked, full_llms, full_schema, full_af)
    assert next(f for f in findings_two if f.category == "crawlers").title == "2 AI search bots blocked in robots.txt"

    # 4. All bots disallowed -> 0/20
    all_blocked = parse_robots_txt("User-agent: *\nDisallow: /")
    comp_all = {c.category: c for c in readiness_components(full_render, all_blocked, full_llms, full_schema, full_af)}
    assert comp_all["crawlers"].earned == 0

    # 5. Generated robots.txt earns 20/20
    gen_statuses = parse_robots_txt(generate_robots_txt_snippet())
    comp_gen = {c.category: c for c in readiness_components(full_render, gen_statuses, full_llms, full_schema, full_af)}
    assert comp_gen["crawlers"].earned == 20

    # 6. Disallow: /pricing for * -> warning listing /pricing and < 20 points
    pricing_blocked = parse_robots_txt("User-agent: *\nDisallow: /pricing")
    comp_price = {c.category: c for c in readiness_components(full_render, pricing_blocked, full_llms, full_schema, full_af)}
    assert comp_price["crawlers"].earned == 15
    _, findings_price = score_technical_readiness(full_render, pricing_blocked, full_llms, full_schema, full_af)
    pf = next(f for f in findings_price if f.category == "crawlers")
    assert pf.severity == "warning"
    assert "/pricing" in pf.detail

    # 7. RFC 9309 longest match + tie break: Disallow: / + Allow: /pricing
    allow_pricing = parse_robots_txt("User-agent: *\nDisallow: /\nAllow: /pricing")
    assert all(s.status == "blocked" for s in allow_pricing if s.purpose == "search")
    assert _match_best_rule([("disallow", "/"), ("allow", "/pricing")], "/pricing")[0] == "allow"

    # 8. Wildcard/anchor Disallow: /*.pdf$ doesn't block /pricing
    pdf_only = parse_robots_txt("User-agent: *\nDisallow: /*.pdf$")
    comp_pdf = {c.category: c for c in readiness_components(full_render, pdf_only, full_llms, full_schema, full_af)}
    assert comp_pdf["crawlers"].earned == 20
    assert all(s.blocked_paths == [] for s in pdf_only)

    # 9. Site with everything except llms.txt scores 95/100 (weights sum to 20+25+20+5+30 = 100)
    no_llms = LlmsTxtCheck(exists=False, url="https://ok.test/llms.txt")
    no_llms_comp = readiness_components(full_render, gen_statuses, no_llms, full_schema, full_af)
    assert [c.max_points for c in no_llms_comp] == [20, 25, 20, 5, 30]
    score_no_llms, findings_no_llms = score_technical_readiness(full_render, gen_statuses, no_llms, full_schema, full_af)
    assert score_no_llms == 95
    assert next(f for f in findings_no_llms if f.category == "llms_txt").severity == "warning"


def test_audit_fetches_pricing_subpage_for_extracted_context() -> None:
    import asyncio
    import json
    from unittest.mock import AsyncMock, patch

    import httpx

    from app.models import PromptProbeResult, VisibilityResult
    from app.services.auditor import audit_website
    from app.services.generators import build_generated_fixes

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/":
            return httpx.Response(
                200,
                text="""
                <html><head><title>Acme Cloud</title></head>
                <body>
                  <h1>Acme Cloud</h1>
                  <p>Cloud analytics platform for small engineering teams.</p>
                  <a href="/pricing">Pricing</a>
                </body></html>
                """,
            )
        if request.url.path == "/pricing":
            return httpx.Response(
                200,
                text="""
                <html><head><title>Pricing — Acme Cloud</title></head>
                <body>
                  <h1>Simple plans</h1>
                  <p>Starter tier costs $29/mo with unlimited dashboards.</p>
                </body></html>
                """,
            )
        return httpx.Response(404)

    real_async_client = httpx.AsyncClient

    def client_factory(*args, **kwargs):  # type: ignore[no-untyped-def]
        kwargs["transport"] = httpx.MockTransport(handler)
        return real_async_client(*args, **kwargs)

    with (
        patch("app.services.auditor.validate_public_url_async", new=AsyncMock(return_value=None)),
        patch("app.services.auditor.httpx.AsyncClient", side_effect=client_factory),
    ):
        audit = asyncio.run(audit_website("https://acme.test/"))

    assert any("$29/mo" in s for s in audit.extracted_context.price_snippets)
    vis = VisibilityResult(
        visibility_score=0,
        mention_rate_pct=0.0,
        mode="demo",
        model_used="demo-simulator",
        prompt_results=[PromptProbeResult(prompt="Best analytics?", raw_answer="No mention", brand_mentioned=False)],
    )
    fixes = asyncio.run(build_generated_fixes("Acme Cloud", "https://acme.test/", "Analytics", [], audit, vis))
    app_ld = json.loads(fixes.json_ld_product_or_app)
    assert app_ld["offers"]["price"] == "29"


def test_js_diff_proxy_blocks_non_public_targets() -> None:
    import asyncio
    from unittest.mock import AsyncMock, patch

    from app.services.js_diff import _SSRFGuardProxy

    async def fake_validate(u: str) -> None:
        if "127.0.0.1" in u or "169.254.169.254" in u:
            raise ValueError("Non-public address")

    class _MockWriter:
        def __init__(self) -> None:
            self.buf = bytearray()
            self.closed = False

        def write(self, data: bytes) -> None:
            self.buf.extend(data)

        async def drain(self) -> None:
            pass

        def close(self) -> None:
            self.closed = True

    async def exercise() -> tuple[bytes, bool]:
        proxy = _SSRFGuardProxy()
        reader = asyncio.StreamReader()
        reader.feed_data(b"CONNECT 169.254.169.254:80 HTTP/1.1\r\nHost: 169.254.169.254:80\r\n\r\n")
        reader.feed_eof()
        writer = _MockWriter()
        await proxy._handle_client(reader, writer)  # type: ignore[arg-type]
        return bytes(writer.buf), proxy.blocked_non_public

    with patch("app.services.auditor.validate_public_url_async", new=AsyncMock(side_effect=fake_validate)):
        raw_resp, blocked = asyncio.run(exercise())

    assert b"403 Forbidden" in raw_resp
    assert blocked is True


def test_js_diff_passes_loopback_proxy_flag_and_blocks_loopback_redirect() -> None:
    import asyncio
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    import threading
    from unittest.mock import AsyncMock, patch

    import pytest

    from app.services import js_diff

    # 1. Verify Chrome CLI always includes --proxy-bypass-list=<-loopback>
    captured_args: list[tuple[object, ...]] = []

    class _FakeProc:
        returncode = 0

        async def communicate(self) -> tuple[bytes, bytes]:
            return b"<html><body><p>Hello world rendered content</p></body></html>", b""

        def kill(self) -> None:
            pass

    async def fake_exec(*args: object, **kwargs: object) -> _FakeProc:
        captured_args.append(args)
        return _FakeProc()

    with (
        patch("app.services.auditor.validate_public_url_async", new=AsyncMock(return_value=None)),
        patch("app.services.js_diff.find_chrome_binary", return_value="/usr/bin/fake-chrome"),
        patch("app.services.js_diff.asyncio.create_subprocess_exec", side_effect=fake_exec),
    ):
        res = asyncio.run(js_diff.diff_raw_vs_rendered("https://example.com/", 5, False))

    assert res.checked is True
    assert captured_args
    assert "--proxy-bypass-list=<-loopback>" in captured_args[0]

    # 2. Verify proxy also blocks plain GET http://127.0.0.1/ (no bypass on HTTP GET)
    async def block_loopback(u: str) -> None:
        from app.services.auditor import _validate_url_syntax_and_literal

        if _validate_url_syntax_and_literal(u) is None:
            return
        raise ValueError("Allowed domain")

    async def exercise_get_loopback() -> tuple[bytes, bool]:
        proxy = js_diff._SSRFGuardProxy()
        reader = asyncio.StreamReader()
        reader.feed_data(b"GET http://127.0.0.1:8000/api/health HTTP/1.1\r\nHost: 127.0.0.1:8000\r\n\r\n")
        reader.feed_eof()

        class _BufWriter:
            def __init__(self) -> None:
                self.buf = bytearray()

            def write(self, data: bytes) -> None:
                self.buf.extend(data)

            async def drain(self) -> None:
                pass

            def close(self) -> None:
                pass

        writer = _BufWriter()
        await proxy._handle_client(reader, writer)  # type: ignore[arg-type]
        return bytes(writer.buf), proxy.blocked_non_public

    with patch("app.services.auditor.validate_public_url_async", new=AsyncMock(side_effect=block_loopback)):
        resp_get, blocked_get = asyncio.run(exercise_get_loopback())
    assert b"403 Forbidden" in resp_get
    assert blocked_get is True

    # 3. Live headless Chrome test when Chrome & local sockets are available
    chrome = js_diff.find_chrome_binary()
    if not chrome:
        return

    secret_hits: list[str] = []

    class SecretHandler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:  # noqa: N802
            secret_hits.append(self.path)
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"secret-internal-payload")

        def log_message(self, *args: object) -> None:
            pass

    try:
        secret_srv = ThreadingHTTPServer(("127.0.0.1", 0), SecretHandler)
    except PermissionError:
        pytest.skip("Sandbox forbids binding local HTTP server for live Chrome check")
        return

    secret_port = int(secret_srv.server_address[1])

    class RedirectHandler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:  # noqa: N802
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(
                f'<html><head><meta http-equiv="refresh" content="0;url=http://127.0.0.1:{secret_port}/"></head><body>Redirecting</body></html>'.encode()
            )

        def log_message(self, *args: object) -> None:
            pass

    landing_srv = ThreadingHTTPServer(("127.0.0.1", 0), RedirectHandler)
    landing_port = int(landing_srv.server_address[1])

    t1 = threading.Thread(target=secret_srv.serve_forever, daemon=True)
    t2 = threading.Thread(target=landing_srv.serve_forever, daemon=True)
    t1.start()
    t2.start()

    async def allow_only_landing(target_url: str) -> None:
        if f":{landing_port}" in target_url:
            return
        raise ValueError("Non-public address")

    try:
        with patch("app.services.auditor.validate_public_url_async", new=AsyncMock(side_effect=allow_only_landing)):
            live_res = asyncio.run(js_diff.diff_raw_vs_rendered(f"http://127.0.0.1:{landing_port}/", 1, False))
        # In restricted sandboxes where localhost connect fails, zero hits also holds; on real host Chrome is blocked by proxy.
        assert secret_hits == []
        assert live_res.checked is False
    finally:
        landing_srv.shutdown()
        secret_srv.shutdown()
        landing_srv.server_close()
        secret_srv.server_close()


def test_content_finding_lists_missing_checks_in_plain_words() -> None:
    from app.models import AnswerFirstMetrics
    from app.services.auditor import _missing_content_signals

    weak = AnswerFirstMetrics(
        word_count=400, h2_h3_count=8, question_headings=["How much?"], question_heading_ratio=0.125,
        table_count=0, list_count=2, avg_paragraph_words=40, has_pricing_signals=False, quotable_fact_count=0,
    )
    # Same rules as the workspace checklist: lists pass (2+), short answers pass (10-65 words).
    assert _missing_content_signals(weak) == ["question-style headings", "pricing in the HTML", "quotable facts"]

    strong = weak.model_copy(update={
        "question_heading_ratio": 0.5, "has_pricing_signals": True, "quotable_fact_count": 3,
    })
    assert _missing_content_signals(strong) == []
