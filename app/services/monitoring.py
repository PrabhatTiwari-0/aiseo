"""Compact owner-only observations, independent of mutable report/verification state."""

import json
import logging
from datetime import datetime

from app.services.site_crawl import clean

GOOD = {"ok", "redirected"}
BAD = {"missing", "loop", "server error"}
HISTORY = 26
logger = logging.getLogger(__name__)


def site_key(url):
    return clean(url, url) or url.split("#", 1)[0]


def page_snapshot(report):
    audit = report["technical_audit"]
    render = audit["render_check"]
    failed = bool(render.get("fetch_error")) or (render.get("status_code") or 0) >= 400
    checks = {c["area"] + " · " + c["label"]: c["state"] for c in render.get("page_checks", [])}
    for bot in audit.get("crawler_statuses", []):
        if bot["status"] in {"blocked", "allowed"}:
            checks["Crawler · " + bot["bot_name"]] = "review" if bot["status"] == "blocked" else "found"
    return dict(
        score=None if failed else audit["readiness_score"],
        failed=failed,
        checks={} if failed else checks,
        metadata={
            label: (render.get(key) or "")[:2048]
            for label, key in (
                ("Page title", "meta_title"),
                ("Search description", "meta_description"),
                ("Canonical URL", "canonical_url"),
                ("Final URL", "final_url"),
            )
            if key in render
        },
        layers={}
        if failed
        else {c["label"]: [c["earned"], c["max_points"]] for c in audit.get("score_breakdown", [])},
    )


def crawl_snapshot(result):
    targets = {}
    for link in result["links"]:
        targets.setdefault(link["target"], [link["state"], link["source"]])
    pages = {}
    for p in result["pages"]:
        targets.setdefault(p["url"], [p["state"], ""])
        if p["state"] in GOOD and "issues" in p:
            pages[p["url"]] = [p.get("first_ms"), [i["area"] + " · " + i["label"] for i in p["issues"]]]
    return dict(
        targets=targets,
        pages=pages,
        checked=result["checked"],
        discovered=result["discovered"],
        limited=bool(result.get("notices")),
        limit=result.get("limit"),
    )


def compare(kind, before, after):
    groups = {k: [] for k in ("worse", "better", "new", "remaining", "unknown", "changed")}

    def record(group, label, detail=""):
        groups[group].append({"label": label, "detail": detail})

    if kind == "page":
        if after["failed"] or before["failed"]:
            record("unknown", "Page checks unavailable", "A page could not be loaded. Repeat the scan.")
        else:
            for label, old_value in before.get("metadata", {}).items():
                new_value = after.get("metadata", {}).get(label)
                if new_value is not None and old_value != new_value:
                    record("changed", label, f"{old_value or 'Missing'} → {new_value or 'Missing'}")
            for label in sorted(before["checks"].keys() | after["checks"].keys()):
                a, b = before["checks"].get(label), after["checks"].get(label)
                if b == "review":
                    record({"found": "worse", "review": "remaining"}.get(a, "new"), label)
                elif a == "review":
                    record("better" if b == "found" else "unknown", label)
            for label, (points, cap) in after["layers"].items():
                old = before["layers"].get(label)
                if old and old[1] == cap and old[0] != points:
                    record(
                        "better" if points > old[0] else "worse",
                        label,
                        f"{old[0]} → {points} out of {cap}",
                    )
    else:
        for url in sorted(before["targets"].keys() | after["targets"].keys()):
            a, _ = before["targets"].get(url, ["not checked", ""])
            b, source = after["targets"].get(url, ["not checked", ""])
            note = f"{a} → {b}" + (" · Linked from " + source if source else "")
            if b in BAD:
                record("worse" if a in GOOD else "remaining" if a in BAD else "new", url, note)
            elif a in BAD:
                record("better" if b in GOOD else "unknown", url, note)
            elif a in GOOD and b not in GOOD:
                record("unknown", url, note)
            t1, old = before["pages"].get(url, [None, []])
            t2, current = after["pages"].get(url, [None, []])
            for issue in sorted(set(old) | set(current)):
                if url not in after["pages"]:
                    record("unknown", issue, url)
                elif issue not in current:
                    # Crawls previously only stored flags. Only an explicit pass confirms repair.
                    if issue in after.get("passes", {}).get(url, []):
                        record("better", issue, url)
                    else:
                        record("unknown", issue, url)
                elif issue in old:
                    record("remaining", issue, url)
                elif issue in before.get("passes", {}).get(url, []):
                    record("worse", issue, url)
                else:
                    record("new", issue, url)
            if t1 is not None and t2 is not None:
                if t1 < 1000 <= t2 and t2 - t1 >= 300:
                    record("worse", "Slower response", f"{url} · {t1} → {t2} ms")
                if t2 < 1000 <= t1 and t1 - t2 >= 300:
                    record("better", "Faster response", f"{url} · {t1} → {t2} ms")
    return groups


def summary(kind, data):
    if kind == "page":
        return {
            "score": data["score"],
            "failed": data["failed"],
            "flags": sum(s == "review" for s in data["checks"].values()),
        }
    return {k: data[k] for k in ("checked", "discovered", "limited", "limit")} | {
        "broken": sum(state in BAD for state, _ in data["targets"].values())
    }


def save_snapshot(db, scan_id, kind, data, at, source="manual", legacy=False):
    scan = db.execute("SELECT user_id,url FROM scans WHERE id=?", (scan_id,)).fetchone()
    if not scan or not scan["user_id"]:
        return
    user = scan["user_id"]
    site = site_key(scan["url"])
    key = (user, site, kind)
    prev = db.execute(
        "SELECT id,body FROM observations WHERE owner=? AND site=? AND kind=? ORDER BY at DESC,id DESC LIMIT 1",
        key,
    ).fetchone()
    alert = ""
    if not legacy:
        reasons = []
        if kind == "page" and data["failed"]:
            reasons.append("Page could not be checked")
        if kind == "crawl" and not data["pages"]:
            reasons.append("No HTML pages checked")
        if prev:
            old = json.loads(prev["body"])
            diff = compare(kind, old, data)
            if (
                kind == "page"
                and old["score"] is not None
                and data["score"] is not None
                and data["score"] < old["score"]
            ):
                reasons.append(f"Readiness fell from {old['score']} to {data['score']}")
            if diff["worse"]:
                reasons.append(f"{len(diff['worse'])} worse")
            if diff["new"]:
                reasons.append(f"{len(diff['new'])} newly detected")
        alert = " · ".join(reasons)
    db.execute(
        """INSERT INTO observations(owner,site,kind,scan_id,at,source,body,summary,alert,previous)
        VALUES (?,?,?,?,?,?,?,?,?,?)""",
        (
            *key,
            scan_id,
            at,
            source,
            json.dumps(data),
            json.dumps(summary(kind, data)),
            alert,
            prev["id"] if prev else None,
        ),
    )
    db.execute(
        """DELETE FROM observations WHERE id IN (SELECT id FROM observations WHERE owner=? AND site=? AND kind=? ORDER BY at DESC,id DESC LIMIT -1 OFFSET ?)""",
        (*key, HISTORY),
    )
    return alert


def record_page(db, scan_id, source="manual", legacy=False):
    row = db.execute(
        "SELECT report_json,created_at FROM scans WHERE id=? AND user_id<>''", (scan_id,)
    ).fetchone()
    if (
        not row
        or db.execute(
            "SELECT 1 FROM observations WHERE scan_id=? AND kind='page'", (scan_id,)
        ).fetchone()
    ):
        return
    return save_snapshot(
        db,
        scan_id,
        "page",
        page_snapshot(json.loads(row["report_json"])),
        datetime.fromisoformat(row["created_at"]).timestamp(),
        source,
        legacy,
    )


def record_crawl(db, scan_id, result, source="manual", legacy=False):
    data = crawl_snapshot(result)
    data["passes"] = {p["url"]: p["passes"] for p in result["pages"] if p.get("passes")}
    return save_snapshot(db, scan_id, "crawl", data, result["at"], source, legacy)


def initialize(db):
    existing = db.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='observations'"
    ).fetchone()
    db.execute("""CREATE TABLE IF NOT EXISTS observations(
      id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, site TEXT NOT NULL, kind TEXT NOT NULL,
      scan_id TEXT NOT NULL, at REAL NOT NULL, source TEXT NOT NULL, body TEXT NOT NULL, summary TEXT NOT NULL,
      alert TEXT NOT NULL, previous INTEGER, seen INTEGER NOT NULL DEFAULT 0)""")
    db.execute(
        "CREATE INDEX IF NOT EXISTS observation_alerts ON observations(owner,seen,at DESC) WHERE alert<>''"
    )
    db.execute(
        "CREATE INDEX IF NOT EXISTS observation_history ON observations(owner,site,kind,at DESC,id DESC)"
    )
    db.execute("CREATE INDEX IF NOT EXISTS observation_scan ON observations(scan_id,kind)")
    db.execute("""CREATE TABLE IF NOT EXISTS fix_marks(
        observation INTEGER NOT NULL, issue TEXT NOT NULL, status TEXT NOT NULL,
        PRIMARY KEY(observation,issue))""")
    db.execute("""CREATE TRIGGER IF NOT EXISTS cleanup_fix_marks AFTER DELETE ON observations
        BEGIN DELETE FROM fix_marks WHERE observation=OLD.id; END""")
    if not existing:
        for row in db.execute("SELECT id FROM scans WHERE user_id<>'' ORDER BY created_at"):
            try:
                record_page(db, row["id"], legacy=True)
            except (ValueError, TypeError, KeyError, AttributeError):
                logger.warning("Skipping unreadable historic page check")
        for row in db.execute(
            "SELECT scan_id,result FROM diagnostics WHERE result IS NOT NULL ORDER BY started"
        ):
            try:
                record_crawl(db, row["scan_id"], json.loads(row["result"]), legacy=True)
            except (ValueError, TypeError, KeyError, AttributeError):
                logger.warning("Skipping unreadable historic crawl")
