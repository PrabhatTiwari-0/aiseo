"""Branded executive PDF Gap Report exporter built with fpdf2."""

from __future__ import annotations

from fpdf import FPDF

from app.models import ScanReport


def _latin(text: str) -> str:
    """Normalize text for built-in core PDF fonts without unicode encoding crashes."""
    replacements = {
        "\u2014": "-",
        "\u2013": "-",
        "\u2192": "->",
        "\u2022": "*",
        "\u201c": '"',
        "\u201d": '"',
        "\u2018": "'",
        "\u2019": "'",
        "\u00b7": "|",
    }
    out = text
    for src, dst in replacements.items():
        out = out.replace(src, dst)
    return out.encode("latin-1", "replace").decode("latin-1")


class _OpticGeoPdf(FPDF):
    def footer(self) -> None:
        self.set_y(-13)
        self.set_font("Helvetica", "I", 8)
        self.set_text_color(120, 125, 138)
        self.cell(0, 8, f"OpticGEO Visibility & Readiness Audit  |  Page {self.page_no()}", align="C")


def render_pdf_report(report: ScanReport) -> bytes:
    """Render a client-ready PDF Gap Report for sales sprints and executive reviews."""
    pdf = _OpticGeoPdf()
    pdf.set_margins(14, 14, 14)
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.add_page()

    # Cover / Header Banner
    pdf.set_fill_color(17, 18, 22)
    pdf.rect(0, 0, 210, 42, style="F")
    pdf.set_xy(14, 10)
    pdf.set_font("Helvetica", "B", 18)
    pdf.set_text_color(244, 244, 245)
    pdf.cell(0, 8, _latin(f"AI Visibility & Readiness Report: {report.brand_name}"), new_x="LMARGIN", new_y="NEXT")

    pdf.set_x(14)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(161, 161, 170)
    pdf.cell(
        0,
        6,
        _latin(f"Target: {report.url}   |   Scanned: {report.created_at[:19]} UTC   |   Mode: {report.visibility.mode}"),
        new_x="LMARGIN",
        new_y="NEXT",
    )

    # KPI Score Strip
    from app.services.visibility import measured_report

    report = measured_report(report)
    ta = report.technical_audit
    vis = report.visibility
    kpis = [
        ("Overall score", f"{report.overall_score}/100"),
        ("Tech Readiness", f"{ta.readiness_score}/100"),
        ("AI Visibility", f"{vis.visibility_score}/100" if vis.visibility_score is not None else "N/A"),
        ("Mention Rate", f"{vis.mention_rate_pct}%" if vis.visibility_score is not None else "N/A"),
    ]
    col_w = 44
    start_x = 14
    for idx, (label, val) in enumerate(kpis):
        x = start_x + idx * (col_w + 2)
        pdf.set_fill_color(244, 244, 245)
        pdf.set_draw_color(220, 220, 225)
        pdf.rect(x, 48, col_w, 18, style="FD")
        pdf.set_xy(x + 3, 50)
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(100, 105, 115)
        pdf.cell(col_w - 6, 4, _latin(label), new_x="LMARGIN", new_y="NEXT")
        pdf.set_x(x + 3)
        pdf.set_font("Helvetica", "B", 13)
        pdf.set_text_color(20, 20, 25)
        pdf.cell(col_w - 6, 8, _latin(val))

    pdf.set_xy(14, 72)

    def section_heading(title: str) -> None:
        pdf.ln(3)
        pdf.set_x(14)
        pdf.set_font("Helvetica", "B", 12)
        pdf.set_text_color(30, 64, 175)
        pdf.cell(0, 7, _latin(title), new_x="LMARGIN", new_y="NEXT")
        pdf.set_draw_color(225, 228, 234)
        pdf.line(14, pdf.get_y(), 196, pdf.get_y())
        pdf.ln(3)

    # 1. Technical Findings
    section_heading("1. Technical AI-Readiness Findings")
    for f in ta.findings:
        pdf.set_x(14)
        pdf.set_font("Helvetica", "B", 10)
        if f.severity == "critical":
            pdf.set_text_color(185, 28, 28)
        elif f.severity == "warning":
            pdf.set_text_color(180, 83, 9)
        else:
            pdf.set_text_color(4, 120, 87)
        pdf.multi_cell(0, 5, _latin(f"[{f.severity.upper()}] {f.title}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_x(14)
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(55, 65, 81)
        pdf.multi_cell(0, 4.5, _latin(f"{f.detail} Fix: {f.recommendation}"), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1.5)

    if ta.render_check.page_checks:
        section_heading("Page checks (HTML only, separate from readiness)")
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(31, 41, 55)
        for check in ta.render_check.page_checks:
            status = {"found": "Found", "review": "Review", "na": "Not applicable"}[check.state]
            text = f"[{status}] {check.area} / {check.label} - {check.detail}. {check.fix}"
            pdf.multi_cell(0, 5, _latin(text), new_x="LMARGIN", new_y="NEXT")

    # 2. Multi-Engine Breakdown & Share of Voice
    if vis.engine_breakdown:
        section_heading("2. AI Engine Visibility Breakdown")
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(31, 41, 55)
        for eb in vis.engine_breakdown:
            pdf.set_x(14)
            rank_str = f"Avg Rank #{eb.avg_rank}" if eb.avg_rank else "Unranked"
            pdf.multi_cell(
                0,
                5,
                _latin(f"* {eb.engine.upper()} ({eb.model_used}): {eb.visibility_score}/100 | {eb.mention_rate_pct}% mentions | {rank_str}"),
                new_x="LMARGIN",
                new_y="NEXT",
            )

    if vis.competitor_shares:
        pdf.ln(2)
        pdf.set_x(14)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(31, 41, 55)
        pdf.cell(0, 5.5, "Share of Voice:", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9)
        for share in vis.competitor_shares[:6]:
            pdf.set_x(14)
            tag = " (Target Brand)" if share.is_target_brand else ""
            pdf.cell(
                0,
                5,
                _latin(f"  - {share.name}{tag}: {share.mentions} mention(s) ({share.share_pct}%)"),
                new_x="LMARGIN",
                new_y="NEXT",
            )

    # 3. Prompt & Citation Gap Matrix
    if vis.prompt_results:
        section_heading("3. Measured buyer questions and citations")
    else:
        section_heading("AI visibility was not measured. This score covers site readiness only.")
    for probe in vis.prompt_results:
        status = f"Mentioned (#{probe.brand_rank})" if probe.brand_mentioned and probe.brand_rank else (
            "Mentioned" if probe.brand_mentioned else "ABSENT"
        )
        if probe.runs > 1 and probe.mentioned_runs is not None:
            status += f" - mentioned in {probe.mentioned_runs} of {probe.runs} answers"
        pdf.set_x(14)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(17, 24, 39)
        pdf.multi_cell(0, 5, _latin(f"[{probe.engine.upper()}] {probe.prompt}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_x(14)
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(75, 85, 99)
        pdf.multi_cell(0, 4.5, _latin(f"Status: {status} | Sentiment: {probe.sentiment} | {probe.accuracy_notes}"), new_x="LMARGIN", new_y="NEXT")
        if probe.cited_sources:
            pdf.set_x(14)
            cites = ", ".join(s.url for s in probe.cited_sources[:3])
            pdf.multi_cell(0, 4.5, _latin(f"Citations to target: {cites}"), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1.5)

    # 4. Priority Answer-First Rewrites
    section_heading("4. Priority Answer-First Content Fixes")
    for rw in report.fixes.answer_first_rewrites[:4]:
        pdf.set_x(14)
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(17, 24, 39)
        pdf.multi_cell(0, 5, _latin(f"H2: {rw.suggested_h2}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_x(14)
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(55, 65, 81)
        pdf.multi_cell(0, 4.5, _latin(rw.suggested_answer), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1.5)

    return bytes(pdf.output())
