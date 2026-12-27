"""Reconstruct fixes from retained observations, keeping user claims separate from evidence."""

import hashlib
import json

from app.services.monitoring import BAD, GOOD


def checks(row):
    body = json.loads(row["body"])
    if row["kind"] == "page":
        for label, state in body["checks"].items():
            if state in ("review", "found"):
                yield row["site"], label, state == "found"
        return
    for url, (state, _) in body["targets"].items():
        if state in GOOD | BAD:
            yield url, "Link destination", state in GOOD
    for url, (_, issues) in body["pages"].items():
        for label in body.get("passes", {}).get(url, []):
            yield url, label, True
        for label in issues:
            yield url, label, False


def tracker(db, owner, site):
    rows = db.execute(
        """SELECT id,site,kind,body,at FROM observations
        WHERE owner=? AND site=? ORDER BY at,id""",
        (owner, site),
    )
    marks = {
        (r["observation"], r["issue"]): r["status"]
        for r in db.execute(
            """
        SELECT f.* FROM fix_marks f JOIN observations o ON o.id=f.observation
        WHERE o.owner=? AND o.site=?""",
            (owner, site),
        )
    }
    items = {}
    latest = {}
    for row in rows:
        kind = row["kind"]
        latest[kind] = row["id"]
        for url, label, passed in checks(row):
            key = hashlib.sha256(json.dumps([kind, url, label]).encode()).hexdigest()
            if passed and key not in items:
                continue
            item = items.setdefault(key, {"key": key, "url": url, "label": label, "kind": kind, "first": row["at"]})
            if passed:
                status = "verified"
            else:
                if item.get("status") == "verified":
                    item["returned"] = True
                status = marks.get((row["id"], key), "working" if item.get("status") == "working" else "open")
            item.update(status=status, observation=row["id"], at=row["at"])
    for item in items.values():
        if item["observation"] != latest[item["kind"]]:
            item["status"] = "unconfirmed"
    return sorted(items.values(), key=lambda i: (i["status"] == "verified", i["url"], i["label"]))
