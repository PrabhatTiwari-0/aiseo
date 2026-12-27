from app.services.auditor import analyze_html_document
from app.services.generators import render_markdown_report
from app.services.graph import build_kova_sandbox_report
from app.services.pdf_exporter import render_pdf_report


def check(html):
    result = analyze_html_document(html, "https://example.org/pricing")[0]
    return {row.label: row for row in result.page_checks}


def test_checks_use_source_before_head_is_removed():
    rows = check('''<html lang="en"><head><title>Pricing</title>
      <meta name="description" content="Plans">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <meta property="og:image" content="https://example.org/a.png"></head>
      <body><h1>Pricing</h1><img alt="" width="50" height="20">
      <label for="a">Your email</label><input id="a"><input type="hidden">
      <label>Name<input></label><textarea aria-label="Notes"></textarea></body></html>''')
    assert len(rows) == 12
    assert {key for key, row in rows.items() if row.state == "review"} == {
        "Open Graph title", "Open Graph description"}
    assert rows["Form labels"].detail.startswith("0 of 3")
    assert all(bool(row.fix) == (row.state == "review") for row in rows.values())


def test_missing_controls_and_images_are_not_failures():
    rows = check("<html><h1>Profile</h1></html>")
    assert sum(r.state == "na" for r in rows.values()) == 3
    assert check("") == {}
    rows = check('''<html><meta property="og:image" content="https://[">
      <meta name="viewport" content="user-scalable=no">
      <img src="/a"><input placeholder="Name"></html>''')
    for key in ["Pinch zoom", "Image alternatives", "Form labels", "Image dimensions", "Preview image"]:
        assert rows[key].state == "review"


def test_checks_survive_report_export_without_changing_scores():
    report = build_kova_sandbox_report()
    score = report.technical_audit.readiness_score
    report.technical_audit.render_check.page_checks = list(check("<html><h1>Hi</h1></html>").values())
    assert "Page language" in render_markdown_report(report)
    assert render_pdf_report(report).startswith(b"%PDF")
    assert report.technical_audit.readiness_score == score
