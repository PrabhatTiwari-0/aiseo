"""Bounded, anonymous site traversal. Never follow a link before checking its destination."""

import asyncio
import ipaddress
import re
import socket
import time
from collections import defaultdict, deque
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree

import httpx
from bs4 import BeautifulSoup

from app.services.auditor import _is_public_ip
from app.services.page_checks import inspect_page

AGENT = "OpticGEO"
LIMIT = 2_000_000


def clean(base, ref):
    try:
        if not ref or len(ref) > 2048 or re.search(r"[\\\x00-\x1f]", ref):
            return ""
        p = urlsplit(urljoin(base, ref.strip()))
        if p.scheme not in ("https", "http") or not p.hostname or p.username is not None:
            return ""
        if p.port is not None and p.port != (443 if p.scheme == "https" else 80):
            return ""
        host = p.hostname.encode("idna").decode("ascii").lower()
        if not re.fullmatch(r"[a-z0-9.-]+", host) or host.endswith((".local", ".internal", ".localhost")):
            return ""
        url = urlunsplit((p.scheme, host, p.path or "/", p.query, ""))
        return url if len(url) <= 2048 else ""
    except (ValueError, UnicodeError):
        return ""


def origin(url):
    return "/".join(url.split("/", 3)[:3])


async def fetch(url):
    """Pin the connection to a validated IP while retaining TLS and the original Host."""
    p = urlsplit(url)
    start = time.monotonic()
    async with asyncio.timeout(7):
        infos = await asyncio.get_running_loop().getaddrinfo(p.hostname, None, type=socket.SOCK_STREAM)
        ips = [ipaddress.ip_address(row[4][0]) for row in infos]
        if not ips or not all(_is_public_ip(ip) for ip in ips):
            raise ValueError("Blocked destination")
        ip = min(ips, key=lambda addr: addr.version)
        target = httpx.URL(url).copy_with(host=str(ip))
        headers = {"host": p.hostname, "user-agent": AGENT + "/1.0", "accept-encoding": "identity"}
        async with httpx.AsyncClient(trust_env=False, timeout=6) as client:
            async with client.stream(
                "GET", target, headers=headers, extensions={"sni_hostname": p.hostname}
            ) as res:
                first = round((time.monotonic() - start) * 1000)
                body = bytearray()
                if res.headers.get("content-encoding", "identity") != "identity":
                    raise ValueError("Unsupported encoding")
                async for data in res.aiter_raw():
                    body.extend(data)
                    if len(body) > LIMIT:
                        break
                return (
                    res.status_code,
                    res.headers,
                    bytes(body),
                    first,
                    round((time.monotonic() - start) * 1000),
                )


async def crawl(start, limit, external=False, progress=None, request=fetch, interval=0.3):
    root = clean(start, start)
    if not root:
        raise ValueError("Only public pages on standard HTTP or HTTPS ports can be crawled.")
    home = origin(root)
    pages, links, notices = [], [], []
    rules, visited, queued, maps = {}, {}, {root}, set()
    queue = deque([root])
    outside = set()
    budget = limit * 2 + 25
    begun = time.monotonic()
    last = defaultdict(float)
    result = dict(pages=pages, links=links, notices=notices, limit=limit, discovered=1, requests=0)

    async def get(url):
        if result["requests"] >= budget:
            raise TimeoutError()
        domain = origin(url)
        delay = max(interval, rules[domain].crawl_delay(AGENT) or 0) if rules.get(domain) else interval
        await asyncio.sleep(max(0, last[domain] + delay - time.monotonic()))
        last[domain] = time.monotonic()
        result["requests"] += 1
        return await request(url)

    async def allowed(url):
        domain = origin(url)
        if domain not in rules:
            code, _, body, *_ = await get(domain + "/robots.txt")
            parser = RobotFileParser()
            if code in (404, 410):
                parser.allow_all = True
            elif code == 200 and len(body) <= LIMIT:
                parser.parse(body.decode("utf8", "replace").splitlines())
            else:
                parser.disallow_all = True
                notices.append(f"Skipped {domain} because robots.txt returned {code}.")
            rules[domain] = parser
        return rules[domain].can_fetch(AGENT, url)

    def enqueue(url):
        if not url or url in queued or len(queued) >= 3000:
            return
        if origin(url) != home:
            if not external or len(outside) >= 15:
                return
            outside.add(url)
        else:
            queue.append(url)
        queued.add(url)
        result["discovered"] = len(queued)

    enqueue(home + "/")

    async def visit(url):
        row = dict(url=url, final=url, state="unchecked", status=None, internal=origin(url) == home)
        seen = set()
        for _ in range(6):
            target = row["final"]
            if target in seen:
                row["state"] = "loop"
                return row
            seen.add(target)
            if not await allowed(target):
                row["state"] = "excluded"
                return row
            code, headers, body, first, elapsed = await get(target)
            row.update(status=code, first_ms=first, total_ms=elapsed, size=min(len(body), LIMIT))
            if code in (301, 302, 303, 307, 308):
                dest = clean(target, headers.get("location", ""))
                if not dest or origin(dest) != origin(target):
                    row["state"] = "redirect outside scope"
                    return row
                row["final"] = dest
                continue
            if code in (404, 410):
                row["state"] = "missing"
            elif code in (401, 403, 429):
                row["state"] = "restricted"
            elif code >= 500:
                row["state"] = "server error"
            elif 200 <= code < 300:
                row["state"] = "redirected" if target != url else "ok"
                if len(body) > LIMIT:
                    row["state"] = "size limit"
                elif row["internal"] and "html" in headers.get("content-type", "").lower():
                    soup = BeautifulSoup(body, "html.parser")
                    row["title"] = soup.title.get_text(strip=True)[:160] if soup.title else ""
                    checks = inspect_page(soup)
                    row["passes"] = [c.area+" · "+c.label for c in checks if c.state=="found"]
                    row["issues"] = [c.model_dump() for c in checks if c.state == "review"]
                    row["scripts"] = len(soup.select("script[src]"))
                    base = soup.find("base", href=True)
                    base_url = clean(target, base["href"]) if base else target
                    if "nofollow" not in str(soup.find("meta", attrs={"name": "robots"})).lower():
                        unique = set()
                        for a in soup.find_all(["a", "area"], href=True, limit=600):
                            if "nofollow" in a.get("rel", []):
                                continue
                            dest = clean(base_url or target, a["href"])
                            if not dest or dest in unique or dest == target:
                                continue
                            unique.add(dest)
                            enqueue(dest)
                            if len(links) < 4000 and dest in queued:
                                links.append(
                                    dict(source=target, target=dest, text=a.get_text(" ", strip=True)[:100])
                                )
            return row
        row["state"] = "redirect limit"
        return row

    async def sitemap():
        candidates = deque((rules[home].site_maps() or [])[:4] + [home + "/sitemap.xml"])
        while candidates and len(maps) < 5:
            url = clean(root, candidates.popleft())
            if not url or origin(url) != home or url in maps or not await allowed(url):
                continue
            maps.add(url)
            code, _, body, *_ = await get(url)
            if code != 200 or len(body) > LIMIT or b"<!DOCTYPE" in body.upper() or b"\0" in body:
                continue
            try:
                xml = ElementTree.fromstring(body)
            except (ElementTree.ParseError, LookupError, ValueError):
                notices.append("An invalid sitemap was skipped.")
                continue
            for node in xml.findall("./*/{*}loc")[:3000]:
                dest = clean(url, node.text)
                if dest and origin(dest) == home:
                    if xml.tag.endswith("sitemapindex"):
                        candidates.append(dest)
                    else:
                        enqueue(dest)

    async def run():
        while queue or outside:
            if len(pages) >= limit and queue:
                notices.append("Page limit reached. Additional URLs remain unchecked.")
                queue.clear()
            if not queue:
                if not outside:
                    break
                url = min(outside)
                outside.remove(url)
            else:
                url = queue.popleft()

            try:
                row = await visit(url)
            except (OSError, ValueError, httpx.HTTPError, TimeoutError):
                row = dict(url=url, final=url, state="unreachable", status=None, internal=origin(url) == home)
            visited[url] = row
            if row["internal"]:
                pages.append(row)
            if progress:
                progress(len(pages))
            if row["status"] != 429 and url == root and rules.get(home) and not rules[home].disallow_all:
                try:
                    await sitemap()
                except (ElementTree.ParseError, OSError, ValueError, httpx.HTTPError, TimeoutError):
                    notices.append("Sitemap unavailable. Continued with discovered links.")
            if result["requests"] >= budget or row["status"] == 429 and row["internal"]:
                notices.append("Stopped at the request limit or a server rate limit.")
                break

    try:
        async with asyncio.timeout(150):
            await run()
    except TimeoutError:
        notices.append("Time limit reached. Showing partial results.")
    for link in links:
        dest = visited.get(link["target"], {})
        link.update(state=dest.get("state", "unchecked"), status=dest.get("status"), final=dest.get("final"))
    if len(links) >= 4000 or len(queued) >= 3000:
        notices.append("Discovery or link reporting limit reached.")
    result.update(seconds=round(time.monotonic() - begun, 1), sitemaps=len(maps), checked=len(visited))
    return result
