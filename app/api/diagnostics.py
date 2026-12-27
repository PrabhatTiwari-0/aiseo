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

from app.api.dependencies import require_current_user, get_scan_repository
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
            db.execute(
                """UPDATE diagnostics SET status=?,result=COALESCE(?,result)
                          WHERE scan_id=? AND started=? AND status='running'""",
                (status, payload, scan_id, now),
            )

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
            db.execute("SELECT COUNT(*) FROM vitals WHERE scan_id=? AND at>?", (scan, now - 60)).fetchone()[0]
            >= 600
        ):
            raise HTTPException(429)
        db.execute(
            "INSERT OR REPLACE INTO vitals VALUES (?,?,?,?,?,?)", (scan, m.name, m.device, m.id, m.value, now)
        )
        db.execute(
            """DELETE FROM vitals WHERE rowid IN (SELECT rowid FROM vitals
                      WHERE scan_id=? ORDER BY at DESC LIMIT -1 OFFSET 30000)""",
            (scan,),
        )
    return Response(status_code=204)
