"""Background runner for scheduled recurring OpticGEO scans."""

from __future__ import annotations

import asyncio
import json
import logging
import time
from datetime import UTC, datetime, timedelta

from app.core.config import Settings
from app.core.entitlements import (
    EntitlementError,
    get_entitlements,
    validate_scan_request,
)
from app.models import ScanRequest
from app.repositories.sqlite import SQLiteScanRepository
from app.services.mailer import send_digest
from app.services.monitoring import record_crawl
from app.services.scan_service import ScanService
from app.services.site_crawl import crawl

logger = logging.getLogger(__name__)
_SCHEDULE_LOCKS: dict[str, asyncio.Lock] = {}


def _get_lock(schedule_id: str) -> asyncio.Lock:
    lock = _SCHEDULE_LOCKS.get(schedule_id)
    if lock is None:
        lock = asyncio.Lock()
        _SCHEDULE_LOCKS[schedule_id] = lock
    return lock


async def run_due_schedules(
    settings: Settings,
    repository: SQLiteScanRepository,
    now: datetime | None = None,
) -> int:
    """Execute all due scheduled scans, respecting owner plan quotas. Returns count run."""
    current = now or datetime.now(UTC)
    due = repository.list_due_schedules(current.isoformat())
    if not due:
        return 0

    service = ScanService(settings=settings, repository=repository)
    executed = 0

    for sched in due:
        sid = sched["id"]
        lock = _get_lock(sid)
        if lock.locked():
            continue
        async with lock:
            user_id = sched.get("user_id", "").strip()
            user = repository.get_user_by_id(user_id) if user_id else None
            if not user_id or user is None:
                logger.info("Removing unowned or orphaned schedule %s", sid)
                repository.delete_orphaned_schedule(sid)
                continue

            if not repository.claim_schedule(sched, current):
                continue
            tier = user.get("plan_tier", "free")
            if sched.get("cadence") == "daily" and tier in {"free", "starter"}:
                repository.schedule_result(sid, "plan restricted")
                continue
            ent = get_entitlements(tier)
            engines = [e for e in ent.allowed_engines if e in ("gemini", "perplexity", "openai")] or [
                "gemini"
            ]

            used_scans = repository.get_monthly_usage(user["id"])
            used_probes = repository.get_monthly_probes(user["id"])
            try:
                validate_scan_request(
                    tier=tier,
                    engines=engines[:1],
                    prompt_count=3,
                    run_js_diff=False,
                    scans_used_this_month=used_scans,
                    probes_used_this_month=used_probes,
                    has_byok=False,
                )
            except EntitlementError:
                # Advance next_run_at so exhausted accounts don't spin every tick.
                repository.schedule_result(sid, "quota reached")
                continue

            try:
                req = ScanRequest(
                    url=sched["url"],
                    brand_name=sched["brand_name"],
                    engines=engines[:1],
                    allow_demo_fallback=True,
                    use_cache=False,
                )
                report = await service.execute_scan(req)
                note = repository.assign_scan_owner(report.id, user_id, "scheduled") or ""
                repository.increment_usage(user_id, probes=len(report.visibility.prompt_results))
                executed += 1
                result = "page checked"
                if report.technical_audit.render_check.fetch_error:
                    result = "page unavailable"
                if sched.get("monitor_crawl") == "yes" and sched["cadence"] == "weekly":
                    try:
                        with repository._connect() as db:
                            enabled = db.execute(
                                "SELECT 1 FROM scheduled_scans WHERE id=? AND user_id=? AND monitor_crawl='yes'",
                                (sid, user_id),
                            ).fetchone()
                        if enabled:
                            snapshot = await crawl(
                                report.technical_audit.render_check.final_url or report.url, 25
                            )
                            snapshot["at"] = time.time()
                            with repository._connect() as db:
                                inserted = db.execute(
                                    """INSERT OR IGNORE INTO diagnostics(scan_id,status,done,result,started)
                                  SELECT id,'complete',?,?,? FROM scans WHERE id=? AND user_id=?""",
                                    (
                                        len(snapshot["pages"]),
                                        json.dumps(snapshot),
                                        snapshot["at"],
                                        report.id,
                                        user_id,
                                    ),
                                )
                                if inserted.rowcount:
                                    alert = record_crawl(db, report.id, snapshot, "scheduled")
                                    if alert:
                                        note += " · Crawl: " + alert
                                    result = (
                                        "crawl limited"
                                        if snapshot["notices"]
                                        else "page and crawl checked"
                                    )
                    except Exception:
                        result = "crawl failed"
                        note += " · Crawl failed"
                        logger.warning("Scheduled crawl failed for %s", sid)
                repository.schedule_result(sid, result)
                # Recheck opt-in after network work so a cancelled digest stays cancelled.
                current_schedule = next(
                    (s for s in repository.list_schedules(user_id) if s["id"] == sid), {}
                )
                if current_schedule.get("digest") == "weekly" and (
                    settings.smtp_host or settings.resend_api_key
                ):
                    last = sched.get("last_digest_at")
                    if not last or current - datetime.fromisoformat(last) >= timedelta(days=7):
                        score = report.technical_audit.readiness_score
                        if await send_digest(
                            settings,
                            user["email"],
                            sched["brand_name"],
                            score,
                            sched.get("last_digest_score", ""),
                            report.id,
                            note.strip(" ·"),
                        ):
                            repository.record_digest(sid, current, score)
                        else:
                            repository.schedule_result(sid, "email failed")
                            logger.warning("Digest delivery failed")
            except Exception as exc:  # noqa: BLE001 — keep other schedules running
                repository.schedule_result(sid, "check failed")
                logger.warning("Scheduled scan %s failed: %s", sid, type(exc).__name__)

    return executed


async def scheduler_loop(
    settings: Settings, repository: SQLiteScanRepository, interval_seconds: int = 300
) -> None:
    """Wake every 5 minutes to execute due scheduled scans."""
    while True:
        try:
            await run_due_schedules(settings, repository)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Scheduler tick error: %s", exc)
        await asyncio.sleep(interval_seconds)
