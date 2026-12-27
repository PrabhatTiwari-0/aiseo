"""Private site reports and optional, origin-scoped web-vitals collection."""

import asyncio
import json
import math
import secrets
import time
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, ValidationError

from app.api.dependencies import get_scan_repository, require_current_user
from app.services.fix_tracking import tracker
from app.services.monitoring import compare, record_crawl, site_key
from app.services.site_crawl import clean, crawl, origin

router = APIRouter(prefix="/api")
STATIC = Path(__file__).parent.parent / "static"
tasks = set()


class Options(BaseModel):
    limit: int = Field(default=25, ge=1, le=200)
    external: bool = False


class Metric(BaseModel):
    name: Literal["LCP", "CLS", "INP", "FCP", "TTFB"]
    device: Literal["mobile", "desktop"]
    value: float = Field(ge=0, le=3600000, allow_inf_nan=False)
    id: str = Field(min_length=1, max_length=100, pattern=r"^[a-zA-Z0-9_-]+$")


def owner(scan_id: str, user=Depends(require_current_user), repo=Depends(get_scan_repository)):
    if repo.get_scan_owner(scan_id) != user["id"]:
        raise HTTPException(404, "Scan not found")
    report = repo.get(scan_id)
    url = clean(report.url, report.technical_audit.render_check.final_url or report.url)
    if not url:
        raise HTTPException(400, "A standard public web address is required.")
    return repo, url, user["id"]


@router.get("/scans/{scan_id}/diagnostics")
def read(scan_id: str, account=Depends(owner)):
    repo, url, _ = account
    with repo._connect() as db:
        row = db.execute("SELECT * FROM diagnostics WHERE scan_id=?", (scan_id,)).fetchone()
        metrics = db.execute(
            "SELECT name, device, value FROM vitals WHERE scan_id=? AND at>? ORDER BY value",
            (scan_id, time.time() - 28 * 86400),
        ).fetchall()
    groups = {}
    for m in metrics:
        groups.setdefault(m["device"] + "." + m["name"], []).append(m["value"])
    status = row["status"] if row else "idle"
    if status == "running" and row["started"] < time.time() - 180:
        status = "interrupted"
    return dict(
        status=status,
        url=url,
        done=row["done"] if row else 0,
        started=row["started"] if row else 0,
        token=row["token"] if row else None,
        report=json.loads(row["result"]) if row and row["result"] else None,
        metrics={
            key: dict(n=len(values), p75=values[math.ceil(len(values) * 0.75) - 1])
            for key, values in groups.items()
        },
    )


@router.post("/scans/{scan_id}/crawl", status_code=202)
async def start(scan_id: str, options: Options, account=Depends(owner)):
    repo, url, uid = account
    now = time.time()
    with repo._connect() as db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute(
            """SELECT 1 FROM diagnostics d JOIN scans s ON s.id=d.scan_id
                        WHERE s.user_id=? AND (started>? OR (status='running' AND started>?))""",
            (uid, now - 60, now - 180),
        ).fetchone():
            raise HTTPException(429, "One crawl at a time. Wait a minute before restarting.")
        if (
            db.execute(
                "SELECT COUNT(*) FROM diagnostics WHERE status='running' AND started>?", (now - 180,)
            ).fetchone()[0]
            >= 4
        ):
            raise HTTPException(429, "Crawl capacity reached. Try again shortly.")
        db.execute(
            """INSERT INTO diagnostics(scan_id,started,status) VALUES(?,?,'running')
                     ON CONFLICT(scan_id) DO UPDATE SET started=excluded.started,status='running',done=0""",
            (scan_id, now),
        )

    def update(n):
        with repo._connect() as db:
            if not db.execute(
                "UPDATE diagnostics SET done=? WHERE scan_id=? AND started=? AND status='running'",
                (n, scan_id, now),
            ).rowcount:
                raise asyncio.CancelledError()

    async def job():
        try:
            result = await crawl(url, options.limit, options.external, update)
            result["at"] = time.time()
            status, payload = "complete", json.dumps(result)
        except (Exception, asyncio.CancelledError):
            status, payload = "interrupted", None
        with repo._connect() as db:
            updated = db.execute(
                """UPDATE diagnostics SET status=?,result=COALESCE(?,result)
                          WHERE scan_id=? AND started=? AND status='running'""",
                (status, payload, scan_id, now),
            )
            if updated.rowcount and payload:
                record_crawl(db, scan_id, result)

    task = asyncio.create_task(job())
    tasks.add(task)
    task.add_done_callback(tasks.discard)
    return {"status": "running"}


@router.delete("/scans/{scan_id}/crawl")
def stop(scan_id: str, account=Depends(owner)):
    with account[0]._connect() as db:
        db.execute(
            "UPDATE diagnostics SET status='cancelled' WHERE scan_id=? AND status='running'", (scan_id,)
        )
    return {"status": "cancelled"}


@router.post("/scans/{scan_id}/monitor")
@router.delete("/scans/{scan_id}/monitor")
def monitor(scan_id: str, request: Request, account=Depends(owner)):
    repo, url, _ = account
    token = secrets.token_urlsafe(24) if request.method == "POST" else None
    with repo._connect() as db:
        db.execute(
            """INSERT INTO diagnostics(scan_id,token,origin) VALUES(?,?,?)
                   ON CONFLICT(scan_id) DO UPDATE SET token=excluded.token,origin=excluded.origin""",
            (scan_id, token, origin(url)),
        )
        if not token:
            db.execute("DELETE FROM vitals WHERE scan_id=?", (scan_id,))
    return {"token": token}


@router.get("/vitals/{token}.js")
def script(token: str, repo=Depends(get_scan_repository)):
    with repo._connect() as db:
        row = db.execute("SELECT origin FROM diagnostics WHERE token=?", (token,)).fetchone()
    if not row:
        raise HTTPException(404)
    js = (
        "(()=>{if(location.origin!=="
        + json.dumps(row["origin"])
        + "||navigator.doNotTrack==='1'||navigator.globalPrivacyControl)return;"
        "const endpoint=document.currentScript.src.slice(0,-3);\n"
        + (STATIC / "web-vitals.js").read_text()
        + "\n"
        + (STATIC / "observer.js").read_text()
        + "\n})();"
    )
    return Response(js, media_type="application/javascript", headers={"Cache-Control": "no-store"})


@router.post("/vitals/{token}", status_code=204)
async def collect(token: str, request: Request, repo=Depends(get_scan_repository)):
    raw = bytearray()
    async for part in request.stream():
        raw.extend(part)
        if len(raw) > 512:
            raise HTTPException(413)
    try:
        m = Metric.model_validate_json(raw)
    except ValidationError:
        raise HTTPException(400, "Invalid metric") from None
    now = time.time()
    with repo._connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT scan_id FROM diagnostics WHERE token=? AND origin=?",
            (token, request.headers.get("origin")),
        ).fetchone()
        if not row:
            raise HTTPException(404)
        scan = row["scan_id"]
        db.execute("DELETE FROM vitals WHERE scan_id=? AND at<?", (scan, now - 28 * 86400))
        if (
            db.execute(
                "SELECT COUNT(*) FROM vitals WHERE scan_id=? AND at>?", (scan, now - 60)
            ).fetchone()[0]
            >= 600
        ):
            raise HTTPException(429)
        db.execute(
            "INSERT OR REPLACE INTO vitals VALUES (?,?,?,?,?,?)",
            (scan, m.name, m.device, m.id, m.value, now),
        )
        db.execute(
            """DELETE FROM vitals WHERE rowid IN (SELECT rowid FROM vitals
                      WHERE scan_id=? ORDER BY at DESC LIMIT -1 OFFSET 30000)""",
            (scan,),
        )
    return Response(status_code=204)


@router.get("/scans/{scan_id}/changes")
def changes(
    scan_id: str,
    kind: Literal["page", "crawl"] = "page",
    before: int | None = None,
    after: int | None = None,
    account=Depends(owner),
):
    repo, _, uid = account
    with repo._connect() as db:
        db.execute("BEGIN")
        target = db.execute("SELECT url FROM scans WHERE id=? AND user_id=?", (scan_id, uid)).fetchone()
        if not target:
            raise HTTPException(404, "Scan not found")
        page = site_key(target["url"])
        rows = db.execute(
            """SELECT id,at,summary,alert,seen,source,scan_id,previous FROM observations
             WHERE owner=? AND site=? AND kind=? ORDER BY at DESC,id DESC""",
            (uid, page, kind),
        ).fetchall()
        ids = [row["id"] for row in rows]
        if (before is not None and before not in ids) or (after is not None and after not in ids):
            raise HTTPException(404, "Check not found")
        end = ids.index(after) if after is not None else 0
        start = ids.index(before) if before is not None else end + 1
        if start <= end:
            raise HTTPException(400, "Choose an earlier baseline")
        diff = None
        if start < len(ids):

            def load(index):
                return json.loads(
                    db.execute(
                        "SELECT body FROM observations WHERE id=? AND owner=?", (ids[index], uid)
                    ).fetchone()["body"]
                )

            diff = compare(kind, load(start), load(end))
        history = [{**dict(row), "summary": json.loads(row["summary"])} for row in rows]
        return {
            "history": history,
            "before": ids[start] if start < len(ids) else None,
            "after": ids[end] if ids else None,
            "changes": diff,
        }


@router.get("/monitoring/alerts")
def alerts(repo=Depends(get_scan_repository), user=Depends(require_current_user)):
    with repo._connect() as db:
        return [
            dict(r)
            for r in db.execute(
                """SELECT id,scan_id,site,kind,at,alert,previous FROM observations
            WHERE owner=? AND alert<>'' AND seen=0 ORDER BY at DESC,id DESC LIMIT 50""",
                (user["id"],),
            )
        ]


@router.put("/monitoring/alerts/{item_id}/seen")
def acknowledge(item_id: int, repo=Depends(get_scan_repository), user=Depends(require_current_user)):
    with repo._connect() as db:
        if not db.execute(
            "UPDATE observations SET seen=1 WHERE id=? AND owner=? AND alert<>''", (item_id, user["id"])
        ).rowcount:
            raise HTTPException(404, "Alert not found")
    return {"seen": True}


@router.put("/schedules/{schedule_id}/crawl")
def toggle_crawl(
    schedule_id: str,
    enabled: bool,
    repo=Depends(get_scan_repository),
    user=Depends(require_current_user),
):
    with repo._connect() as db:
        if not db.execute(
            "UPDATE scheduled_scans SET monitor_crawl=? WHERE id=? AND user_id=? AND cadence='weekly'",
            ("yes" if enabled else "", schedule_id, user["id"]),
        ).rowcount:
            raise HTTPException(404, "Weekly schedule not found")
    return {"enabled": enabled}


@router.get("/sites")
def sites(repo=Depends(get_scan_repository), user=Depends(require_current_user)):
    uid = user["id"]
    with repo._connect() as db:
        schedules = {}
        for row in db.execute(
            "SELECT url,cadence,next_run_at FROM scheduled_scans WHERE user_id=? ORDER BY next_run_at", (uid,)
        ):
            schedules.setdefault(site_key(row["url"]), dict(row))
        rows = db.execute(
            """WITH ranked AS (
          SELECT site,kind,at,scan_id,summary,
          ROW_NUMBER() OVER (PARTITION BY site,kind ORDER BY at DESC,id DESC) AS pos,
          LEAD(summary) OVER (PARTITION BY site,kind ORDER BY at DESC,id DESC) AS prior,
          SUM(CASE WHEN seen=0 AND alert<>'' THEN 1 ELSE 0 END) OVER (PARTITION BY site) AS alerts
          FROM observations WHERE owner=?
        ) SELECT r.*, s.brand_name FROM ranked r JOIN scans s ON s.id=r.scan_id
          WHERE pos=1 AND s.user_id=? ORDER BY at DESC""",
            (uid, uid),
        )
        result = {}
        for r in rows:
            site = r["site"]
            entry = result.setdefault(site, dict(site=site, alerts=r["alerts"], schedule=schedules.get(site)))
            info = json.loads(r["summary"])
            if r["kind"] == "page":
                entry.update(
                    scan=r["scan_id"],
                    brand=r["brand_name"],
                    at=r["at"],
                    score=info["score"],
                    previous=json.loads(r["prior"])["score"] if r["prior"] else None,
                    flags=info["flags"],
                )
            else:
                entry.update(broken=info["broken"], crawl_at=r["at"])
        return [x for x in result.values() if "scan" in x]


class FixMark(BaseModel):
    observation: int
    issue: str = Field(pattern="^[0-9a-f]{64}$")
    status: Literal["open", "working", "pending"]


def tracked_site(db, uid, scan_id):
    row = db.execute("SELECT url FROM scans WHERE user_id=? AND id=?", (uid, scan_id)).fetchone()
    if not row:
        raise HTTPException(404, "Scan not found")
    return site_key(row["url"])


@router.get("/sites/{scan_id}/fixes")
def fixes(scan_id: str, repo=Depends(get_scan_repository), user=Depends(require_current_user)):
    with repo._connect() as db:
        return tracker(db, user["id"], tracked_site(db, user["id"], scan_id))


@router.put("/sites/{scan_id}/fixes")
def mark_fix(
    scan_id: str, mark: FixMark, repo=Depends(get_scan_repository), user=Depends(require_current_user)
):
    with repo._connect() as db:
        db.execute("BEGIN IMMEDIATE")
        site = tracked_site(db, user["id"], scan_id)
        items = tracker(db, user["id"], site)
        for item in items:
            if (
                item["key"] == mark.issue
                and item["observation"] == mark.observation
                and item["status"] not in ("verified", "unconfirmed")
            ):
                db.execute(
                    "INSERT OR REPLACE INTO fix_marks(observation,issue,status) VALUES(?,?,?)",
                    (mark.observation, mark.issue, mark.status),
                )
                item["status"] = mark.status
                return items
        raise HTTPException(409, "Check changed. Refresh before updating this fix.")
