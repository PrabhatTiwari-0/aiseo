"""Page-level HTML evidence, independent of readiness and live AI scores."""
from __future__ import annotations

import re
from urllib.parse import urlsplit

from bs4 import BeautifulSoup

from app.models.audit import PageCheck


def inspect_page(soup: BeautifulSoup) -> list[PageCheck]:
    rows: list[PageCheck] = []

    def add(area: str, label: str, ok: bool | None, detail: str, fix: str) -> None:
        rows.append(PageCheck(
            area=area, label=label, state="na" if ok is None else "found" if ok else "review",
            detail=detail, fix=fix if ok is False else "",
        ))

    meta = {}
    for tag in soup.find_all("meta"):
        key = str(tag.get("property") or tag.get("name") or "").lower().strip()
        if tag.get("content"):
            meta.setdefault(key, str(tag["content"]).strip())

    def present(area: str, label: str, value: str, fix: str) -> None:
        add(area, label, bool(value), f"{len(value)} characters" if value else "Missing or empty", fix)

    title = soup.title.get_text(strip=True) if soup.title else ""
    present("Search", "Page title", title, "Write a distinct title naming the page and the business.")
    present("Search", "Search description", meta.get("description", ""),
            "Summarize the page in one or two specific sentences for search snippets.")
    headings = sum(bool(h.get_text(strip=True)) for h in soup.find_all("h1"))
    add("Search", "Main heading", headings > 0, f"{headings} H1 headings with text",
        "Use a visible H1 to describe the main subject of the page.")

    lang = str(soup.html.get("lang", "")).strip() if soup.html else ""
    add("Accessibility", "Page language", bool(lang), "Language declared" if lang else "No HTML language",
        "Set the lang attribute on the html element to the language of the page.")
    images = soup.find_all("img")
    missing = sum(not image.has_attr("alt") for image in images)
    add("Accessibility", "Image alternatives", missing == 0 if images else None,
        f"{missing} of {len(images)} images lack an alt attribute" if images else "No images",
        "Describe informative images. Give purely decorative images an empty alt attribute.")
    controls = [el for el in soup.find_all(["input", "select", "textarea"])
                if str(el.get("type", "")).lower() not in {"hidden", "button", "reset", "submit", "image"}]
    labels = {tag.get("for") for tag in soup.find_all("label") if tag.get("for") and tag.get_text(strip=True)}
    unlabeled = 0
    for el in controls:
        parent = el.find_parent("label")
        if not (el.get("id") in labels or (parent and parent.get_text(strip=True))
                or str(el.get("aria-label", "")).strip() or str(el.get("aria-labelledby", "")).strip()):
            unlabeled += 1
    add("Accessibility", "Form labels", unlabeled == 0 if controls else None,
        f"{unlabeled} of {len(controls)} controls lack common label markup" if controls else "No form fields",
        "Connect each field to a visible label using a matching for and id pair.")

    viewport = meta.get("viewport", "").lower()
    responsive = bool(re.search(r"\bwidth\s*=\s*device-width\b", viewport))
    add("Mobile", "Device viewport", responsive, "Uses device width" if responsive else "Device width not declared",
        "Set the viewport meta tag to width=device-width, initial-scale=1.")
    zoom = not re.search(r"\buser-scalable\s*=\s*(?:no|0)\b", viewport)
    add("Mobile", "Pinch zoom", zoom, "No explicit zoom opt-out" if zoom else "Zoom disabled in markup",
        "Remove user-scalable=no and test magnification on a phone.")
    unsized = sum(not all(re.fullmatch(r"[1-9][0-9]*", str(img.get(attr, ""))) for attr in ("width", "height"))
                  for img in images)
    add("Mobile", "Image dimensions", not unsized if images else None,
        f"{unsized} of {len(images)} images lack explicit dimensions" if images else "No images",
        "Check whether CSS already reserves space. Otherwise add width and height to reduce layout shifts.")

    present("Sharing", "Open Graph title", meta.get("og:title", ""),
            "Set og:title to a short title for shared links.")
    present("Sharing", "Open Graph description", meta.get("og:description", ""),
            "Add og:description to explain why someone should open this page.")
    try:
        image = urlsplit(meta.get("og:image", ""))
        absolute = image.scheme in {"https", "http"} and bool(image.hostname)
    except ValueError:
        absolute = False
    add("Sharing", "Preview image", absolute, "Absolute image URL" if absolute else "Missing or invalid image URL",
        "Set og:image to an absolute URL for a publicly accessible preview image.")
    return rows
