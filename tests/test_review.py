from app.models import LlmsTxtCheck
from app.models.audit import RenderDiffResult
from app.services.auditor import analyze_html_document, readiness_components, score_technical_readiness
from app.services.generators import render_markdown_report
from app.services.graph import build_kova_sandbox_report
from app.services.pdf_exporter import render_pdf_report
from app.services.visibility import measured_report


def rendering(body, diff=None, error=None):
    url = "https://test.example"
    render, schema, metrics, _ = analyze_html_document(
        f"<html><head><title>Page</title></head><body>{body}</body></html>", url
    )
    if diff:
        render.js_diff = diff
    render.fetch_error = error
    args = render, [], LlmsTxtCheck(exists=False, url=url), schema, metrics
    component = readiness_components(*args)[1]
    findings = [f for f in score_technical_readiness(*args)[1] if f.category == "rendering"]
    assert len(findings) == 1
    return component.earned, findings[0].severity


def test_static_text_has_no_rendering_word_cutoff():
    for count in (27, 119, 120, 121):
        assert rendering('<div id="root">' + "word " * count + "</div>") == (25, "pass")
    assert rendering('<div id="root">Loading...</div>') == (0, "warning")
    assert rendering("") == (0, "warning")
    assert rendering("", error="HTTP 403") == (0, "critical")
    assert rendering("Text", RenderDiffResult(checked=True, hidden_pct=60, raw_word_count=1,
                                              rendered_word_count=3)) == (10, "warning")


def test_export_excludes_unmeasured_and_failed_results():
    report = build_kova_sandbox_report()
    for p in report.visibility.prompt_results:
        p.mode = "demo"
    md = render_markdown_report(report)
    assert "not measured" in md and "None/100" not in md and "mention rate" not in md
    assert "**Status:**" not in md
    assert render_pdf_report(report).startswith(b"%PDF")
    first, second = report.visibility.prompt_results[:2]
    first.mode = second.mode = "gemini_grounded"
    first.error = second.error = "quota"
    assert measured_report(report).visibility.visibility_score is None
    first.error = None
    clean = measured_report(report)
    assert clean.visibility.prompt_results == [first]
    assert clean.visibility.visibility_score is not None
    assert render_markdown_report(report).count("**Status:**") == 1


async def test_weekly_digest_opt_in_and_owner(tmp_path):
    from datetime import UTC, datetime, timedelta
    from unittest.mock import AsyncMock, patch
    from app.core.config import Settings
    from app.repositories import SQLiteScanRepository
    from app.services.scheduler import run_due_schedules

    settings = Settings(database_path=str(tmp_path / "mail.db"), smtp_host="test.invalid")
    repo = SQLiteScanRepository(settings.database_path)
    repo.create_user("owner", "owner@example.org", "Owner", "unused")
    repo.create_schedule("job", "owner", "https://example.org", "Test", "weekly")
    assert not repo.set_digest("job", "other", True)
    now = datetime.now(UTC)
    with (patch("app.services.scheduler.ScanService.execute_scan", new=AsyncMock(return_value=build_kova_sandbox_report())),
          patch("app.services.scheduler.send_digest", new=AsyncMock(return_value=True)) as send):
        assert await run_due_schedules(settings, repo, now + timedelta(days=8)) == 1
        send.assert_not_called()
        assert repo.set_digest("job", "owner", True)
        assert await run_due_schedules(settings, repo, now + timedelta(days=16)) == 1
        assert send.call_args.args[1] == "owner@example.org"
        assert send.call_args.args[4] == ""
        assert await run_due_schedules(settings, repo, now + timedelta(days=24)) == 1
        assert send.call_args.args[4] == "69"
        assert repo.set_digest("job", "owner", False)
        assert await run_due_schedules(settings, repo, now + timedelta(days=32)) == 1
        assert send.call_count == 2
