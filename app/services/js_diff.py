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


async def _pipe_stream(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
    try:
        while chunk := await reader.read(16384):
            writer.write(chunk)
            await writer.drain()
    except (OSError, asyncio.CancelledError):
        pass
    finally:
        try:
            writer.close()
        except OSError:
            pass


class _SSRFGuardProxy:
    """Minimal HTTP/CONNECT proxy that blocks Chrome from navigating to non-public targets."""

    def __init__(self) -> None:
        self.blocked_non_public = False
        self._server: asyncio.AbstractServer | None = None
        self.port = 0

    async def __aenter__(self) -> _SSRFGuardProxy:
        self._server = await asyncio.start_server(self._handle_client, "127.0.0.1", 0)
        sock = self._server.sockets[0]
        self.port = int(sock.getsockname()[1])
        return self

    async def __aexit__(self, *_: object) -> None:
        if self._server is not None:
            self._server.close()
            await self._server.wait_closed()

    async def _handle_client(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        from app.services.auditor import validate_public_url_async

        try:
            head = await reader.readuntil(b"\r\n\r\n")
        except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, OSError):
            writer.close()
            return

        first_line = head.split(b"\r\n", 1)[0].decode("latin1", errors="ignore")
        parts = first_line.split()
        if len(parts) < 2:
            writer.close()
            return
        method, target = parts[0].upper(), parts[1]

        if method == "CONNECT":
            host, _, port_str = target.rpartition(":")
            host = host.strip("[]") or target.strip("[]")
            port = int(port_str) if port_str.isdigit() else 443
            check_url = f"https://{host}"
        else:
            from urllib.parse import urlparse

            parsed = urlparse(target)
            host = parsed.hostname or ""
            port = parsed.port or (443 if parsed.scheme == "https" else 80)
            check_url = target

        try:
            await validate_public_url_async(check_url)
        except ValueError:
            self.blocked_non_public = True
            writer.write(b"HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n")
            await writer.drain()
            writer.close()
            return

        try:
            up_reader, up_writer = await asyncio.open_connection(host, port)
        except OSError:
            writer.write(b"HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n")
            await writer.drain()
            writer.close()
            return

        if method == "CONNECT":
            writer.write(b"HTTP/1.1 200 Connection Established\r\n\r\n")
            await writer.drain()
        else:
            up_writer.write(head)
            await up_writer.drain()

        await asyncio.gather(
            _pipe_stream(reader, up_writer),
            _pipe_stream(up_reader, writer),
        )


async def diff_raw_vs_rendered(
    url: str,
    raw_word_count: int,
    raw_has_pricing: bool,
    timeout_seconds: float = 15.0,
) -> RenderDiffResult:
    """Dump hydrated DOM via headless Chrome and measure content invisible in raw HTML."""
    from app.services.auditor import validate_public_url_async

    try:
        await validate_public_url_async(url)
    except ValueError:
        return RenderDiffResult(
            checked=False,
            engine="chrome-headless",
            raw_word_count=raw_word_count,
            error="Redirected to a non-public address.",
        )

    chrome = find_chrome_binary()
    if not chrome:
        return RenderDiffResult(
            checked=False,
            raw_word_count=raw_word_count,
            error="Headless Chrome binary not found locally.",
        )

    async with _SSRFGuardProxy() as proxy:
        proc = await asyncio.create_subprocess_exec(
            chrome,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            f"--proxy-server=http://127.0.0.1:{proxy.port}",
            "--proxy-bypass-list=<-loopback>",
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

        if proxy.blocked_non_public:
            return RenderDiffResult(
                checked=False,
                engine="chrome-headless",
                raw_word_count=raw_word_count,
                error="Redirected to a non-public address.",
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
