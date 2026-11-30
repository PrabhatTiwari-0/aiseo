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
