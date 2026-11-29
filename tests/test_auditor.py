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
