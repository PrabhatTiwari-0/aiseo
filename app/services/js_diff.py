"""Headless DOM vs Raw HTML diffing to quantify content hidden behind client-side JS."""

from __future__ import annotations

import asyncio
import re
import shutil
from pathlib import Path

from bs4 import BeautifulSoup

from app.models import RenderDiffResult

PRICE_SIGNAL_RE = re.compile(
    r"(\$\s?\d+|€\s?\d+|£\s?\d+|₹\s?\d+|/\s?(mo|month|yr|year|user|seat)|pricing|free plan|free tier)",
    re.IGNORECASE,
)

CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
]


def find_chrome_binary() -> str | None:
    """Locate a local Chrome/Chromium executable if installed."""
    for path in CHROME_CANDIDATES:
        if Path(path).exists():
            return path
    for cmd in ("google-chrome", "chromium", "chromium-browser"):
        resolved = shutil.which(cmd)
        if resolved:
            return resolved
    return None


def compute_dom_diff_metrics(
    rendered_html: str,
    raw_word_count: int,
    raw_has_pricing: bool,
    engine_label: str = "chrome-headless",
) -> RenderDiffResult:
    """Compare visible words and pricing signals between raw HTTP HTML and rendered DOM."""
    soup = BeautifulSoup(rendered_html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()

    visible_text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True))
    rendered_words = len(visible_text.split())
    hidden_words = max(0, rendered_words - raw_word_count)
    hidden_pct = (
        round((hidden_words / rendered_words) * 100, 1)
        if rendered_words > 0
        else 0.0
    )
    rendered_has_pricing = bool(PRICE_SIGNAL_RE.search(visible_text[:5000]))

    return RenderDiffResult(
        checked=True,
        engine=engine_label,
        raw_word_count=raw_word_count,
        rendered_word_count=rendered_words,
        hidden_word_count=hidden_words,
        hidden_pct=hidden_pct,
        pricing_hidden_in_js=(rendered_has_pricing and not raw_has_pricing),
    )


async def diff_raw_vs_rendered(
    url: str,
    raw_word_count: int,
    raw_has_pricing: bool,
    timeout_seconds: float = 15.0,
) -> RenderDiffResult:
    """Dump hydrated DOM via headless Chrome and measure content invisible in raw HTML."""
    chrome = find_chrome_binary()
    if not chrome:
        return RenderDiffResult(
            checked=False,
            raw_word_count=raw_word_count,
            error="Headless Chrome binary not found locally.",
        )

    proc = await asyncio.create_subprocess_exec(
        chrome,
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--virtual-time-budget=3500",
        "--dump-dom",
        url,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )

    try:
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=timeout_seconds)
    except TimeoutError:
        proc.kill()
        return RenderDiffResult(
            checked=False,
            engine="chrome-headless",
            raw_word_count=raw_word_count,
            error=f"Headless render timed out after {timeout_seconds}s.",
        )

    if proc.returncode != 0 or not stdout:
        err_msg = stderr.decode("utf-8", errors="ignore").strip()[:200]
        return RenderDiffResult(
            checked=False,
            engine="chrome-headless",
            raw_word_count=raw_word_count,
            error=err_msg or f"Chrome exited with status {proc.returncode}",
        )

    rendered_html = stdout.decode("utf-8", errors="ignore")
    return compute_dom_diff_metrics(
        rendered_html=rendered_html,
        raw_word_count=raw_word_count,
        raw_has_pricing=raw_has_pricing,
        engine_label="chrome-headless",
    )
