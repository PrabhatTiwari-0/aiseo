"""Background runner for scheduled recurring OpticGEO scans."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
import logging

from app.core.config import Settings
from app.core.entitlements import EntitlementError, get_entitlements, validate_scan_request
from app.models import ScanRequest
from app.repositories.sqlite import SQLiteScanRepository
from app.services.scan_service import ScanService
from app.services.mailer import send_digest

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

            tier = user.get("plan_tier", "free")
            if sched.get("cadence") == "daily" and tier in {"free", "starter"}:
                repository.mark_schedule_ran(sid, "daily", current)
                continue
            ent = get_entitlements(tier)
            engines = [e for e in ent.allowed_engines if e in ("gemini", "perplexity", "openai")] or ["gemini"]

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
                repository.mark_schedule_ran(sid, sched.get("cadence", "weekly"), current)
                continue

            req = ScanRequest(
                url=sched["url"],
                brand_name=sched["brand_name"],
                engines=engines[:1],  # keep recurring runs cost-controlled
                allow_demo_fallback=True,
            )
            try:
                report = await service.execute_scan(req)
                repository.assign_scan_owner(report.id, user_id)
                repository.increment_usage(user_id, probes=len(report.visibility.prompt_results))
                repository.mark_schedule_ran(sid, sched.get("cadence", "weekly"), current)
                executed += 1
                if sched.get("digest") == "weekly" and (settings.smtp_host or settings.resend_api_key):
                    last = sched.get("last_digest_at")
                    if not last or current - datetime.fromisoformat(last) >= timedelta(days=7):
                        score = report.technical_audit.readiness_score
                        if await send_digest(settings, user["email"], sched["brand_name"], score,
                                             sched.get("last_digest_score", ""), report.id):
                            repository.record_digest(sid, current, score)
                        else:
                            logger.warning("Digest delivery failed")
            except Exception as exc:  # noqa: BLE001 — keep other schedules running
                logger.warning("Scheduled scan %s failed: %s", sid, exc)

    return executed


async def scheduler_loop(settings: Settings, repository: SQLiteScanRepository, interval_seconds: int = 300) -> None:
    """Wake every 5 minutes to execute due scheduled scans."""
    while True:
        try:
            await run_due_schedules(settings, repository)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Scheduler tick error: %s", exc)
        await asyncio.sleep(interval_seconds)
