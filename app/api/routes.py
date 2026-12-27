"""Thin HTTP endpoints delegating business logic to ScanService and ScanRepository."""

from __future__ import annotations

import json
import time
import uuid
from datetime import UTC, datetime, timedelta
from urllib.parse import urlparse

import logging
import sqlite3
from typing import Literal
from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from fastapi.responses import JSONResponse, PlainTextResponse, StreamingResponse

from pydantic import BaseModel, Field

from app.services import billing
from app.api.dependencies import (
    get_app_settings,
    get_optional_user,
    get_scan_repository,
    get_scan_service,
    require_current_user,
)
from app.core.auth import (
    create_access_token,
    create_reset_token,
    decode_reset_token_unverified_sub,
    hash_password,
    verify_password,
    verify_reset_token_fingerprint,
)
from app.core.config import Settings
from app.core.entitlements import (
    PLAN_LIMITS,
    EntitlementError,
    get_entitlements,
    validate_scan_request,
)
from app.models import (
    ActionCategory,
    ActionDoneUpdate,
    ActionPlan,
    AuthResponse,
    BrandTrendPoint,
    ChangePasswordRequest,
    FollowupProbeRequest,
    ForgotPasswordRequest,
    GraphPayload,
    LoginRequest,
    OutreachCreateRequest,
    OutreachTarget,
    OutreachUpdateRequest,
    PlanUpgradeRequest,
    QuickAuditBot,
    QuickAuditIssue,
    QuickAuditRequest,
    QuickAuditResponse,
    RegisterRequest,
    ResetPasswordRequest,
    ScanReport,
    ScanRequest,
    ScanSummary,
    UserProfile,
    VerifyRequest,
    VerifyResponse,
)
from app.repositories import ScanRepository
from app.services.auditor import audit_website, validate_public_url, validate_public_url_async

_DEFAULT_SYNC_URL_VALIDATOR = validate_public_url
from app.services.generators import render_markdown_report
from app.services.graph import (
    build_citation_graph,
    build_kova_sandbox_outreach,
    build_kova_sandbox_report,
    build_kova_sandbox_trends,
)
from app.services.mailer import send_password_reset_email
from app.services.pdf_exporter import render_pdf_report
from app.services.scan_service import SandboxReadOnlyError, ScanService
from app.services.visibility import build_default_prompts, measured_report

router = APIRouter(prefix="/api", tags=["opticgeo"])


def _count(repo, event: str) -> None:
    if hasattr(repo, "count_event"):
        try:
            repo.count_event(event)
        except sqlite3.Error:
            logging.getLogger(__name__).warning("Daily counter unavailable")


@router.post("/visits/{page}", status_code=204)
def count_visit(page: Literal["home", "signup"], repo: ScanRepository = Depends(get_scan_repository)):
    _count(repo, page)
    return Response(status_code=204)


def _billing_ready(settings: Settings) -> bool:
    return bool(settings.stripe_secret_key.strip() and settings.stripe_webhook_secret.strip()
                and all(settings.stripe_prices.get(f"{tier}_{period}")
                        for tier in PLAN_LIMITS if tier != "free" for period in ("month", "year")))


@router.get("/health")
async def health_check(settings: Settings = Depends(get_app_settings)) -> dict[str, object]:
    """Return service status and configured AI engine keys."""
    return {
        "status": "ok",
        "billing_ready": _billing_ready(settings),
        "email_ready": bool(settings.smtp_host.strip() or settings.resend_api_key.strip()),
        "gemini_configured": bool(settings.gemini_api_key.strip()),
        "gemini_model": settings.gemini_model,
        "perplexity_configured": bool(settings.perplexity_api_key.strip()),
        "perplexity_model": settings.perplexity_model,
        "openai_configured": bool(settings.openai_api_key.strip()),
        "openai_model": settings.openai_model,
    }


@router.get("/demo/sandbox")
async def get_demo_sandbox() -> dict[str, object]:
    """Return the Kova CRM pre-scan dataset and 3D citation graph for instant exploration."""
    report = build_kova_sandbox_report()
    graph = build_citation_graph(report)
    return {"report": report.model_dump(), "graph": graph.model_dump()}


@router.get("/demo/sandbox/outreach", response_model=list[OutreachTarget])
async def get_demo_sandbox_outreach() -> list[OutreachTarget]:
    """Return read-only example outreach rows for the Kova CRM example report."""
    return build_kova_sandbox_outreach()


@router.get("/demo/sandbox/trends", response_model=list[BrandTrendPoint])
async def get_demo_sandbox_trends() -> list[BrandTrendPoint]:
    """Return a labelled example score history for the Kova CRM example report."""
    return build_kova_sandbox_trends()


def _to_user_profile(row: dict[str, str], repo: ScanRepository) -> UserProfile:
    tier = row.get("plan_tier", "free")
    ent = get_entitlements(tier)
    used = repo.get_monthly_usage(row["id"]) if hasattr(repo, "get_monthly_usage") else 0
    probes = repo.get_monthly_probes(row["id"]) if hasattr(repo, "get_monthly_probes") else 0
    schedules = repo.list_schedules(row["id"]) if hasattr(repo, "list_schedules") else []
    now = datetime.now(UTC)
    resets = (now.replace(day=1) + timedelta(days=32)).replace(day=1).date().isoformat()
    return UserProfile(
        id=row["id"],
        email=row["email"],
        name=row["name"],
        plan_tier=ent.tier,
        subscription_open=bool(row.get("subscription_open")),
        scans_used_this_month=used,
        monthly_scan_quota=ent.monthly_scan_quota,
        probes_used_this_month=probes,
        monthly_probe_quota=ent.monthly_probe_quota,
        scheduled_brands=len(schedules),
        max_brands=ent.max_brands,
        usage_resets_at=resets,
        created_at=row["created_at"],
    )


# NOTE: All four dictionaries below are stored in-process only.
# Scaling beyond a single worker process requires moving caches and rate-limit
# counters to a shared store such as Redis.
_ANON_IP_USAGE: dict[tuple[str, str], int] = {}
_QUICK_AUDIT_CACHE: dict[str, tuple[float, QuickAuditResponse]] = {}
_QUICK_AUDIT_WINDOW_HITS: dict[str, list[float]] = {}
_QUICK_AUDIT_DAILY_HITS: dict[tuple[str, str], int] = {}
_QUICK_CACHE_TTL_SEC = 15 * 60
_QUICK_CACHE_MAX_ENTRIES = 1000
_RATE_COUNTER_MAX_ENTRIES = 10000


def _prune_quick_cache(now_ts: float) -> None:
    """Drop expired entries and cap cache size (oldest-first eviction)."""
    expired = [k for k, (ts, _) in _QUICK_AUDIT_CACHE.items() if (now_ts - ts) >= _QUICK_CACHE_TTL_SEC]
    for k in expired:
        _QUICK_AUDIT_CACHE.pop(k, None)
    while len(_QUICK_AUDIT_CACHE) >= _QUICK_CACHE_MAX_ENTRIES:
        oldest_key = next(iter(_QUICK_AUDIT_CACHE))
        _QUICK_AUDIT_CACHE.pop(oldest_key, None)


def _prune_rate_counters(now_ts: float, today_str: str) -> None:
    """Drop stale window/day entries and enforce upper bounds on counter dicts."""
    cutoff_10m = now_ts - 600
    stale_win = [k for k, hits in _QUICK_AUDIT_WINDOW_HITS.items() if not hits or max(hits) <= cutoff_10m]
    for k in stale_win:
        _QUICK_AUDIT_WINDOW_HITS.pop(k, None)
    while len(_QUICK_AUDIT_WINDOW_HITS) >= _RATE_COUNTER_MAX_ENTRIES:
        _QUICK_AUDIT_WINDOW_HITS.pop(next(iter(_QUICK_AUDIT_WINDOW_HITS)), None)

    for daily_map in (_QUICK_AUDIT_DAILY_HITS, _ANON_IP_USAGE):
        stale_days = [k for k in daily_map if k[1] < today_str]
        for k in stale_days:
            daily_map.pop(k, None)
        while len(daily_map) >= _RATE_COUNTER_MAX_ENTRIES:
            daily_map.pop(next(iter(daily_map)), None)


def _client_ip(request: Request, settings: Settings | None = None) -> str:
    """Resolve visitor IP from trusted proxy headers only when configured."""
    if settings and settings.trust_cf_connecting_ip:
        cf_ip = request.headers.get("cf-connecting-ip", "").strip()
        if cf_ip:
            return cf_ip
    return request.client.host if request.client else "unknown"


async def _ensure_public_url(url: str) -> None:
    """Validate public URL without blocking the event loop unless sync helper is test-patched."""
    if validate_public_url is not _DEFAULT_SYNC_URL_VALIDATOR:
        validate_public_url(url)
    else:
        await validate_public_url_async(url)


def _normalize_quick_url(raw_url: str) -> tuple[str, str]:
    cleaned = raw_url.strip()
    if not cleaned or " " in cleaned:
        raise HTTPException(status_code=400, detail="not_a_url")
    if "://" not in cleaned:
        cleaned = f"https://{cleaned}"
    parsed = urlparse(cleaned)
    host = (parsed.hostname or "").strip()
    if not host or ("." not in host and host != "localhost"):
        raise HTTPException(status_code=400, detail="not_a_url")
    # A pricing page and the homepage can have entirely different checks.
    page = parsed._replace(fragment="", path=parsed.path or "/").geturl()
    return cleaned.split("#", 1)[0], page


def _check_quick_audit_rate_limit(ip: str, now_ts: float) -> None:
    today_str = datetime.fromtimestamp(now_ts, UTC).strftime("%Y-%m-%d")
    _prune_rate_counters(now_ts, today_str)
    cutoff_10m = now_ts - 600
    hits = [t for t in _QUICK_AUDIT_WINDOW_HITS.get(ip, []) if t > cutoff_10m]
    if len(hits) >= 5:
        retry_after = max(1, int(hits[0] + 600 - now_ts))
        raise HTTPException(
            status_code=429,
            detail={"message": "Rate limit exceeded (5 checks per 10 minutes).", "retry_after": retry_after},
            headers={"Retry-After": str(retry_after)},
        )
    day_key = (ip, today_str)
    daily_used = _QUICK_AUDIT_DAILY_HITS.get(day_key, 0)
    if daily_used >= 30:
        raise HTTPException(
            status_code=429,
            detail={"message": "Daily limit reached (30 free checks per day).", "retry_after": 3600},
            headers={"Retry-After": "3600"},
        )
    hits.append(now_ts)
    _QUICK_AUDIT_WINDOW_HITS[ip] = hits
    _QUICK_AUDIT_DAILY_HITS[day_key] = daily_used + 1


_BLOCKING_STATUSES = {401, 403, 406, 429, 451, 503}


def _classify_fetch_failure(status_code: int | None, fetch_error: str) -> dict[str, object]:
    """Turn a failed page fetch into a stable reason code the UI can explain.

    `blocked` matters most: a site that turns our checker away usually turns
    AI crawlers away too, so the UI frames it as a finding, not a user error.
    """
    text = fetch_error.lower()
    if status_code in _BLOCKING_STATUSES:
        reason = "blocked"
    elif status_code == 404:
        reason = "not_found"
    elif status_code is not None and status_code >= 400:
        reason = "server_error"
    elif any(s in text for s in ("nodename nor servname", "name or service not known", "getaddrinfo", "name resolution", "no address associated")):
        reason = "dns"
    elif "timeout" in text or "timed out" in text:
        reason = "timeout"
    elif "redirect" in text:
        reason = "redirects"
    elif "ssl" in text or "certificate" in text:
        reason = "tls"
    else:
        reason = "unreachable"
    return {"reason": reason, "status": status_code}


@router.post("/audit/quick", response_model=QuickAuditResponse)
async def quick_audit(
    payload: QuickAuditRequest,
    request: Request,
    settings: Settings = Depends(get_app_settings),
) -> QuickAuditResponse:
    """Run a fast, deterministic readiness-only audit (no AI calls, not saved to DB)."""
    normalized_url, cache_key = _normalize_quick_url(payload.url)
    try:
        await _ensure_public_url(normalized_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    now_ts = time.time()
    cached = _QUICK_AUDIT_CACHE.get(cache_key)
    if cached and (now_ts - cached[0]) < _QUICK_CACHE_TTL_SEC:
        return cached[1]

    ip = _client_ip(request, settings)
    _check_quick_audit_rate_limit(ip, now_ts)

    audit = await audit_website(normalized_url, timeout_seconds=min(settings.http_timeout_seconds, 8.0), check_js_diff=False)
    if audit.render_check.fetch_error:
        raise HTTPException(
            status_code=502,
            detail=_classify_fetch_failure(audit.render_check.status_code, audit.render_check.fetch_error),
        )

    loss_by_cat = {c.category: max(0, c.max_points - c.earned) for c in audit.score_breakdown}
    issues: list[QuickAuditIssue] = []
    for f in sorted(
        (x for x in audit.findings if x.severity in {"critical", "warning"}),
        key=lambda x: (0 if x.severity == "critical" else 1, -loss_by_cat.get(x.category, 0)),
    ):
        issues.append(
            QuickAuditIssue(
                code=f.category,
                label=f.title,
                severity="bad" if f.severity == "critical" else "warn",
                points_lost=loss_by_cat.get(f.category, 0),
            )
        )
        if len(issues) >= 3:
            break

    h1 = audit.extracted_context.headings[0] if audit.extracted_context.headings else ""
    resp = QuickAuditResponse(
        url=normalized_url,
        final_url=audit.render_check.final_url,
        readiness_score=audit.readiness_score,
        score_breakdown=audit.score_breakdown,
        bots=[
            QuickAuditBot(name=b.bot_name, allowed=(b.status != "blocked"), purpose=b.purpose)
            for b in audit.crawler_statuses
        ],
        has_llms_txt=audit.llms_txt.exists,
        jsonld_types=audit.schema_check.found_types,
        price_visible_in_html=audit.answer_first.has_pricing_signals,
        title=audit.extracted_context.title,
        h1=h1,
        page_checks=audit.render_check.page_checks,
        top_issues=issues,
    )
    _prune_quick_cache(now_ts)
    _QUICK_AUDIT_CACHE.pop(cache_key, None)
    _QUICK_AUDIT_CACHE[cache_key] = (now_ts, resp)
    return resp


def _check_anon_ip_rate_limit(request: Request, settings: Settings) -> None:
    if not settings.enforce_entitlements:
        return
    ip = _client_ip(request, settings)
    now_ts = time.time()
    day = datetime.fromtimestamp(now_ts, UTC).strftime("%Y-%m-%d")
    _prune_rate_counters(now_ts, day)
    key = (ip, day)
    used = _ANON_IP_USAGE.get(key, 0)
    if used >= settings.anon_daily_scan_limit:
        raise HTTPException(
            status_code=429,
            detail="Daily anonymous scan limit reached. Sign in to continue.",
        )
    _ANON_IP_USAGE[key] = used + 1


def _enforce_scan_entitlements(
    payload: ScanRequest,
    user: dict[str, str] | None,
    settings: Settings,
    repo: ScanRepository,
    request: Request | None = None,
) -> None:
    if user is None and not settings.enforce_entitlements:
        return
    if user is None and request is not None:
        _check_anon_ip_rate_limit(request, settings)
    tier = user.get("plan_tier", "free") if user else "free"
    used_scans = repo.get_monthly_usage(user["id"]) if (user and hasattr(repo, "get_monthly_usage")) else 0
    used_probes = repo.get_monthly_probes(user["id"]) if (user and hasattr(repo, "get_monthly_probes")) else 0
    has_byok = bool(
        (payload.gemini_api_key and payload.gemini_api_key.strip())
        or (payload.perplexity_api_key and payload.perplexity_api_key.strip())
        or (payload.openai_api_key and payload.openai_api_key.strip())
    )
    prompt_count = len(payload.prompts) if payload.prompts else 3
    validate_scan_request(
        tier=tier,
        engines=list(payload.engines),
        prompt_count=prompt_count,
        run_js_diff=payload.check_js_diff,
        scans_used_this_month=used_scans,
        probes_used_this_month=used_probes,
        has_byok=has_byok,
    )


@router.post("/auth/register", response_model=AuthResponse, status_code=201)
async def register_user(
    payload: RegisterRequest,
    settings: Settings = Depends(get_app_settings),
    repo: ScanRepository = Depends(get_scan_repository),
) -> AuthResponse:
    """Register a new user account on the free tier."""
    if not hasattr(repo, "get_user_by_email") or not hasattr(repo, "create_user"):
        raise HTTPException(status_code=501, detail="User persistence not supported by active repository.")
    if repo.get_user_by_email(payload.email):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    user_id = f"usr_{uuid.uuid4().hex[:12]}"
    row = repo.create_user(
        user_id=user_id,
        email=payload.email,
        name=payload.name or payload.email.split("@", 1)[0],
        password_hash=hash_password(payload.password),
    )
    token = create_access_token(
        row["id"],
        row["email"],
        row["plan_tier"],
        settings.auth_secret,
        token_version=int(row.get("token_version", 1) or 1),
    )
    _count(repo, "registration")
    return AuthResponse(access_token=token, user=_to_user_profile(row, repo))


@router.post("/auth/login", response_model=AuthResponse)
async def login_user(
    payload: LoginRequest,
    settings: Settings = Depends(get_app_settings),
    repo: ScanRepository = Depends(get_scan_repository),
) -> AuthResponse:
    """Authenticate an existing user and return a bearer token."""
    if not hasattr(repo, "get_user_by_email"):
        raise HTTPException(status_code=501, detail="User persistence not supported by active repository.")
    row = repo.get_user_by_email(payload.email)
    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token = create_access_token(
        row["id"],
        row["email"],
        row["plan_tier"],
        settings.auth_secret,
        token_version=int(row.get("token_version", 1) or 1),
    )
    return AuthResponse(access_token=token, user=_to_user_profile(row, repo))


@router.get("/auth/me", response_model=UserProfile)
async def get_me(
    user: dict[str, str] = Depends(require_current_user),
    repo: ScanRepository = Depends(get_scan_repository),
) -> UserProfile:
    """Return the currently authenticated user's profile and quota usage."""
    return _to_user_profile(user, repo)


@router.post("/auth/forgot-password")
async def forgot_password(
    payload: ForgotPasswordRequest,
    settings: Settings = Depends(get_app_settings),
    repo: ScanRepository = Depends(get_scan_repository),
) -> dict[str, object]:
    """Issue a short-lived password reset token without leaking whether the email exists."""
    token: str | None = None
    if hasattr(repo, "get_user_by_email"):
        row = repo.get_user_by_email(payload.email)
        if row:
            issued = create_reset_token(row["id"], row["password_hash"], settings.auth_secret)
            reset_link = f"{settings.app_base_url.rstrip('/')}/forgot-password?token={issued}"
            sent = await send_password_reset_email(row["email"], reset_link, settings)
            if not sent and settings.environment == "prod":
                logging.getLogger(__name__).warning("Reset delivery failed")
            if settings.environment == "dev":
                token = issued
    return {
        "ok": True,
        "message": "If an account exists for that email, reset instructions are ready.",
        "reset_token": token,
    }


@router.post("/auth/change-password", response_model=AuthResponse)
async def change_password(
    payload: ChangePasswordRequest,
    user: dict[str, str] = Depends(require_current_user),
    settings: Settings = Depends(get_app_settings),
    repo: ScanRepository = Depends(get_scan_repository),
) -> AuthResponse:
    """Change password for the authenticated user, revoke old tokens, and return a fresh session."""
    if not hasattr(repo, "update_user_password"):
        raise HTTPException(status_code=501, detail="Password updates not supported by active repository.")
    if not verify_password(payload.current_password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Current password is incorrect.")
    updated = repo.update_user_password(user["id"], hash_password(payload.new_password))
    if not updated:
        raise HTTPException(status_code=404, detail="User not found.")
    token = create_access_token(
        updated["id"],
        updated["email"],
        updated["plan_tier"],
        settings.auth_secret,
        token_version=int(updated.get("token_version", 1) or 1),
    )
    return AuthResponse(access_token=token, user=_to_user_profile(updated, repo))


@router.post("/auth/reset-password")
async def reset_password(
    payload: ResetPasswordRequest,
    settings: Settings = Depends(get_app_settings),
    repo: ScanRepository = Depends(get_scan_repository),
) -> dict[str, object]:
    """Reset a user's password using a valid single-use reset token."""
    if not hasattr(repo, "get_user_by_id") or not hasattr(repo, "update_user_password"):
        raise HTTPException(status_code=501, detail="Password updates not supported by active repository.")
    claims = decode_reset_token_unverified_sub(payload.token, settings.auth_secret)
    if not claims:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token.")
    user = repo.get_user_by_id(str(claims["sub"]))
    if not user or not verify_reset_token_fingerprint(claims, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Reset token has already been used or expired.")
    repo.update_user_password(user["id"], hash_password(payload.new_password))
    return {"ok": True, "message": "Password updated. Sign in with your new password."}


@router.get("/billing/plans")
async def list_billing_plans(settings: Settings = Depends(get_app_settings)) -> dict[str, object]:
    """Return available subscription tiers and their feature limits."""
    return {
        "plans": [
            {
                "tier": ent.tier,
                "billing_ready": _billing_ready(settings),
                "monthly_price_usd": ent.monthly_price_usd,
                "annual_price_usd": ent.annual_price_usd,
                "max_brands": ent.max_brands,
                "max_prompts_per_scan": ent.max_prompts_per_scan,
                "monthly_scan_quota": ent.monthly_scan_quota,
                "monthly_probe_quota": ent.monthly_probe_quota,
                "allowed_engines": list(ent.allowed_engines),
                "allow_js_diff": ent.allow_js_diff,
                "allow_pdf_export": ent.allow_pdf_export,
                "allow_outreach": ent.allow_outreach,
                "allow_byok": ent.allow_byok,
            }
            for ent in PLAN_LIMITS.values()
        ]
    }


@router.post("/billing/upgrade", response_model=UserProfile)
async def upgrade_plan(
    payload: PlanUpgradeRequest,
    user: dict[str, str] = Depends(require_current_user),
    settings: Settings = Depends(get_app_settings),
    repo: ScanRepository = Depends(get_scan_repository),
) -> UserProfile:
    """Upgrade or switch the authenticated user's subscription tier (dev environment only)."""
    if settings.environment != "dev":
        raise HTTPException(
            status_code=403,
            detail="Direct tier upgrades are disabled in production; use Stripe Checkout.",
        )
    if not hasattr(repo, "update_user_plan"):
        raise HTTPException(status_code=501, detail="Plan updates not supported by active repository.")
    updated = repo.update_user_plan(user["id"], payload.plan_tier)
    if not updated:
        raise HTTPException(status_code=404, detail="User not found.")
    return _to_user_profile(updated, repo)


@router.post("/billing/checkout")
async def create_stripe_checkout(
    payload: PlanUpgradeRequest,
    user: dict[str, str] = Depends(require_current_user),
    settings: Settings = Depends(get_app_settings),
    repo: ScanRepository = Depends(get_scan_repository),
) -> dict[str, str]:
    """Manage existing subscriptions in the portal to avoid overlapping plans."""
    if not settings.stripe_secret_key.strip() or not settings.stripe_webhook_secret.strip():
        raise HTTPException(501, "Online billing is unavailable.")
    origin = settings.app_base_url.rstrip("/")
    customer = user["stripe_customer_id"]
    if customer and user["subscription_open"]:
        portal = await billing.stripe(settings, "billing_portal/sessions", data={
            "customer": customer, "return_url": f"{origin}/workspace/settings",
        })
        return {"checkout_url": portal["url"]}
    if payload.plan_tier == "free":
        raise HTTPException(400, "Free tier does not require checkout.")
    interval = "year" if payload.annual else "month"
    price = settings.stripe_prices.get(f"{payload.plan_tier}_{interval}")
    if not price:
        raise HTTPException(501, "This plan is unavailable.")
    # Validate before charging, including the recurring period and displayed total.
    product = await billing.stripe(settings, f"prices/{price}")
    tier = billing.tier_for_subscription(
        {"status": "active", "items": {"data": [{"price": product}]}}, settings.stripe_prices
    )
    if tier != payload.plan_tier or not product["active"]:
        raise HTTPException(503, "Plan price unavailable.")
    if not customer:
        created = await billing.stripe(settings, "customers", data={
            "email": user["email"], "metadata[user_id]": user["id"],
        }, key=f"customer-{user['id']}")
        customer = repo.bind_customer(user["id"], created["id"])
    form = {
        "mode": "subscription",
        "success_url": f"{origin}/workspace/settings?checkout=success",
        "cancel_url": f"{origin}/pricing",
        "customer": customer,
        "line_items[0][price]": price,
        "line_items[0][quantity]": "1",
        "subscription_data[metadata][user_id]": user["id"],
    }
    session = await billing.stripe(settings, "checkout/sessions", data=form,
                                   key=f"checkout-{customer}-{price}-{int(time.time()) // 300}")
    return {"checkout_url": session["url"]}


@router.post("/billing/webhook")
async def stripe_webhook(
    request: Request,
    stripe_signature: str | None = Header(default=None, alias="Stripe-Signature"),
    settings: Settings = Depends(get_app_settings),
    repo: ScanRepository = Depends(get_scan_repository),
) -> dict[str, bool]:
    if not settings.stripe_webhook_secret.strip() or not settings.stripe_secret_key.strip():
        raise HTTPException(501, "Billing is unavailable.")
    event = billing.verify_event(await request.body(), stripe_signature or "", settings.stripe_webhook_secret.strip())
    if event["type"] in billing.EVENTS:
        customer = event["data"]["object"].get("customer")
        if customer:
            await billing.reconcile(settings, repo, customer)
    return {"received": True}


@router.post("/scan", response_model=ScanReport)
async def run_scan(
    payload: ScanRequest,
    request: Request,
    service: ScanService = Depends(get_scan_service),
    settings: Settings = Depends(get_app_settings),
    repo: ScanRepository = Depends(get_scan_repository),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> ScanReport | JSONResponse:
    """Run technical audit, multi-engine visibility probe, and GEO fix generation."""
    try:
        _enforce_scan_entitlements(payload, user, settings, repo, request=request)
        report = await service.execute_scan(payload)
        if user:
            if hasattr(repo, "assign_scan_owner"):
                repo.assign_scan_owner(report.id, user["id"])
            if hasattr(repo, "assign_outreach_owner"):
                repo.assign_outreach_owner(report.id, user["id"])
            if hasattr(repo, "increment_usage"):
                repo.increment_usage(user["id"], probes=len(report.visibility.prompt_results))
        _count(repo, "scan")
        return report
    except EntitlementError as exc:
        return JSONResponse(
            status_code=402,
            content={"detail": exc.reason, "required_plan": exc.required_plan},
        )
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Scan execution failed: {exc}") from exc


@router.post("/scan/stream")
async def stream_scan(
    payload: ScanRequest,
    request: Request,
    service: ScanService = Depends(get_scan_service),
    settings: Settings = Depends(get_app_settings),
    repo: ScanRepository = Depends(get_scan_repository),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> StreamingResponse:
    """Stream scan progress events over Server-Sent Events (SSE)."""
    try:
        _enforce_scan_entitlements(payload, user, settings, repo, request=request)
    except EntitlementError as exc:
        raise HTTPException(
            status_code=402,
            detail={"message": exc.reason, "required_plan": exc.required_plan},
        ) from exc

    async def event_generator():
        try:
            async for event_name, data in service.stream_scan(payload):
                if event_name == "scan_complete":
                    _count(repo, "scan")
                if event_name == "scan_complete" and user:
                    report_dict = data.get("report") if isinstance(data, dict) else None
                    report_id = report_dict.get("id") if isinstance(report_dict, dict) else None
                    if report_id and hasattr(repo, "assign_scan_owner"):
                        repo.assign_scan_owner(str(report_id), user["id"])
                    if report_id and hasattr(repo, "assign_outreach_owner"):
                        repo.assign_outreach_owner(str(report_id), user["id"])
                    if hasattr(repo, "increment_usage"):
                        prompt_results = (
                            report_dict.get("visibility", {}).get("prompt_results", [])
                            if isinstance(report_dict, dict)
                            else []
                        )
                        probes_count = (
                            len(prompt_results)
                            if isinstance(prompt_results, list)
                            else (len(payload.prompts) or 3)
                        )
                        repo.increment_usage(user["id"], probes=probes_count)
                yield f"event: {event_name}\ndata: {json.dumps(data)}\n\n"
        except Exception as exc:  # noqa: BLE001 — emit structured SSE error event to client
            yield f"event: error\ndata: {json.dumps({'detail': str(exc)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def _require_accessible_scan(
    scan_id: str,
    repo: ScanRepository,
    user: dict[str, str] | None,
    settings: Settings,
    *,
    allow_sandbox: bool = True,
    require_owner_for_delete: bool = False,
) -> None:
    """Enforce scan ownership across all /scans/{scan_id}/* routes, returning 404 on unauthorized access."""
    if scan_id == "kova-sandbox":
        if not allow_sandbox:
            raise HTTPException(status_code=404, detail="Scan report not found.")
        return
    owner = repo.get_scan_owner(scan_id) if hasattr(repo, "get_scan_owner") else ""
    if owner:
        if not user or user["id"] != owner:
            raise HTTPException(status_code=404, detail="Scan report not found.")
        return
    if require_owner_for_delete and settings.environment != "dev":
        raise HTTPException(status_code=404, detail="Scan report not found.")


@router.get("/scans", response_model=list[ScanSummary])
async def list_scans(
    limit: int = 20,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> list[ScanSummary]:
    """List recent saved OpticGEO scans (scoped to user; unowned dev-only when signed out)."""
    clamped = max(1, min(limit, 100))
    if user and hasattr(repo, "list_recent_for_user"):
        return repo.list_recent_for_user(user["id"], limit=clamped)
    if settings.environment == "dev":
        if hasattr(repo, "list_recent_for_user"):
            return repo.list_recent_for_user("", limit=clamped)
        return repo.list_recent(limit=clamped)
    return []


@router.get("/scans/{scan_id}", response_model=ScanReport)
async def get_scan(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> ScanReport:
    """Retrieve a full saved scan report by ID."""
    _require_accessible_scan(scan_id, repo, user, settings, allow_sandbox=False)
    report = repo.get(scan_id)
    if not report:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    return report


@router.get("/scans/{scan_id}/graph", response_model=GraphPayload)
async def get_scan_graph(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> GraphPayload:
    """Return 3D citation constellation nodes and links for a saved scan."""
    _require_accessible_scan(scan_id, repo, user, settings)
    if scan_id == "kova-sandbox":
        return build_citation_graph(build_kova_sandbox_report())
    report = repo.get(scan_id)
    if not report:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    return build_citation_graph(report)


@router.post("/scans/{scan_id}/probe")
async def probe_followup_prompt(
    scan_id: str,
    payload: FollowupProbeRequest,
    service: ScanService = Depends(get_scan_service),
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> dict[str, object]:
    """Probe one additional buyer prompt against an existing scan or the sandbox."""
    _require_accessible_scan(scan_id, repo, user, settings)
    result = await service.probe_followup(scan_id, payload)
    if result is None:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    report, graph = result
    if user and hasattr(repo, "assign_outreach_owner"):
        repo.assign_outreach_owner(scan_id, user["id"])
    return {"report": report.model_dump(), "graph": graph.model_dump()}


@router.get("/scans/{scan_id}/actions", response_model=ActionPlan)
async def get_action_plan(
    scan_id: str,
    service: ScanService = Depends(get_scan_service),
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> ActionPlan:
    """Prioritized fixes for a scan with saved progress and live re-check results."""
    _require_accessible_scan(scan_id, repo, user, settings)
    plan = service.get_action_plan(scan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    return plan


@router.patch("/scans/{scan_id}/actions/{category}", response_model=ActionPlan)
async def mark_action_done(
    scan_id: str,
    category: ActionCategory,
    payload: ActionDoneUpdate,
    service: ScanService = Depends(get_scan_service),
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> ActionPlan:
    """Mark one action as done (self-reported) or not done."""
    _require_accessible_scan(scan_id, repo, user, settings)
    try:
        plan = service.set_action_done(scan_id, category, payload.done)
    except SandboxReadOnlyError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if plan is None:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    return plan


@router.post("/scans/{scan_id}/actions/verify", response_model=VerifyResponse)
async def verify_actions(
    scan_id: str,
    payload: VerifyRequest,
    service: ScanService = Depends(get_scan_service),
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> VerifyResponse:
    """Re-run the free site checks against the live site for some or all actions."""
    _require_accessible_scan(scan_id, repo, user, settings)
    try:
        result = await service.verify_actions(scan_id, payload.categories)
    except SandboxReadOnlyError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if result is None:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    return result


@router.get("/scans/{scan_id}/public")
async def get_public_scorecard(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
    service: ScanService = Depends(get_scan_service),
) -> dict[str, object]:
    """Return compact scorecard data for an explicitly shared scan.

    Simulated answers never reach this public page: engines are listed only when they
    returned real answers, and visibility counts only when it was actually measured.
    """
    if not hasattr(repo, "is_scan_public") or not repo.is_scan_public(scan_id):
        raise HTTPException(status_code=404, detail="Scorecard not found or not public.")
    report = repo.get(scan_id)
    if not report:
        raise HTTPException(status_code=404, detail="Scan report not found.")

    report = measured_report(report)
    engines: dict[str, bool] = {}
    for p in report.visibility.prompt_results:
        if p.mode == "demo" or p.error:
            continue
        engines[p.engine] = engines.get(p.engine, False) or p.brand_mentioned
    visibility_measured = report.visibility.visibility_score is not None and bool(engines)
    readiness = report.technical_audit.readiness_score

    plan = service.get_action_plan(scan_id)
    open_fixes = sorted(
        (i for i in (plan.items if plan else []) if i.status != "verified" and i.readiness_points > 0),
        key=lambda i: i.readiness_points,
        reverse=True,
    )[:3]

    return {
        "scan_id": report.id,
        "brand_name": report.brand_name,
        "url": report.url,
        "created_at": report.created_at,
        "visibility_measured": visibility_measured,
        # One headline number: Overall only when it actually blends measured visibility.
        "headline_label": "Overall score" if visibility_measured else "Site readiness",
        "headline_score": report.overall_score if visibility_measured else readiness,
        "overall_score": report.overall_score if visibility_measured else None,
        "readiness_score": readiness,
        "visibility_score": report.visibility.visibility_score if visibility_measured else None,
        "engines": engines,
        "areas": [
            {
                "category": c.category,
                "label": c.label,
                "earned": c.earned,
                "max_points": c.max_points,
                "summary": c.summary,
            }
            for c in report.technical_audit.score_breakdown
        ],
        "top_fixes": [
            {"title": i.title, "effort": i.effort, "readiness_points": i.readiness_points}
            for i in open_fixes
        ],
    }


@router.get("/scans/{scan_id}/share")
@router.delete("/scans/{scan_id}/share")
async def manage_sharing(
    scan_id: str,
    request: Request,
    repo: ScanRepository = Depends(get_scan_repository),
    user: dict[str, str] = Depends(require_current_user),
) -> dict[str, object]:
    """Only the owner may inspect or revoke a share without deleting the scan."""
    if repo.get_scan_owner(scan_id) != user["id"]:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    if request.method == "DELETE":
        repo.set_scan_public(scan_id, False)
    return {"scan_id": scan_id, "is_public": repo.is_scan_public(scan_id)}


@router.post("/scans/{scan_id}/share")
async def share_scan(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> dict[str, object]:
    """Opt-in to make a scan's summary scorecard publicly shareable."""
    _require_accessible_scan(scan_id, repo, user, settings, allow_sandbox=False)
    if not user or repo.get_scan_owner(scan_id) != user["id"]:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    if not hasattr(repo, "set_scan_public") or not repo.set_scan_public(scan_id, True):
        raise HTTPException(status_code=404, detail="Scan report not found.")
    return {"scan_id": scan_id, "is_public": True}


@router.delete("/scans/{scan_id}", status_code=204)
async def delete_scan(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> Response:
    """Delete a saved scan report (owner required; unowned scans only in dev)."""
    _require_accessible_scan(scan_id, repo, user, settings, allow_sandbox=False, require_owner_for_delete=True)
    if not repo.delete(scan_id):
        raise HTTPException(status_code=404, detail="Scan report not found.")
    return Response(status_code=204)


@router.get("/scans/{scan_id}/report.md", response_class=PlainTextResponse)
async def download_markdown_report(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> PlainTextResponse:
    """Export a saved scan as a downloadable Markdown client gap report."""
    _require_accessible_scan(scan_id, repo, user, settings)
    report = build_kova_sandbox_report() if scan_id == "kova-sandbox" else repo.get(scan_id)
    if not report:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    md = render_markdown_report(report)
    filename = f"opticgeo-{report.brand_name.lower().replace(' ', '-')}-{scan_id}.md"
    return PlainTextResponse(
        content=md,
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/scans/{scan_id}/report.pdf")
async def download_pdf_report(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> Response:
    """Export a saved scan as a branded client-ready PDF Gap Report."""
    _require_accessible_scan(scan_id, repo, user, settings)
    if scan_id != "kova-sandbox" and settings.enforce_entitlements:
        tier = user.get("plan_tier", "free") if user else "free"
        ent = get_entitlements(tier)
        if user is None or not ent.allow_pdf_export:
            return JSONResponse(
                status_code=402,
                content={
                    "detail": "PDF Gap Report export requires Growth or Agency plan.",
                    "required_plan": "growth",
                },
            )
    report = build_kova_sandbox_report() if scan_id == "kova-sandbox" else repo.get(scan_id)
    if not report:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    pdf_bytes = render_pdf_report(report)
    filename = f"opticgeo-{report.brand_name.lower().replace(' ', '-')}-{scan_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/brands", response_model=list[str])
async def list_tracked_brands(
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> list[str]:
    """List distinct brand names with saved scan history."""
    if user:
        return repo.list_tracked_brands(user_id=user["id"])  # type: ignore[call-arg]
    if settings.environment == "dev":
        return repo.list_tracked_brands(user_id="")  # type: ignore[call-arg]
    return []


@router.get("/brands/{brand_name}/trends", response_model=list[BrandTrendPoint])
async def get_brand_trends(
    brand_name: str,
    limit: int = 30,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> list[BrandTrendPoint]:
    """Return chronological readiness and visibility score trends for a brand."""
    clamped = max(1, min(limit, 100))
    if user:
        return repo.list_brand_trends(brand_name=brand_name, limit=clamped, user_id=user["id"])  # type: ignore[call-arg]
    if settings.environment == "dev":
        return repo.list_brand_trends(brand_name=brand_name, limit=clamped, user_id="")  # type: ignore[call-arg]
    return []


@router.get("/outreach", response_model=list[OutreachTarget])
async def list_outreach_targets(
    brand_name: str | None = None,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> list[OutreachTarget]:
    """List third-party citation outreach targets (scoped to user)."""
    if user:
        return repo.list_outreach(brand_name=brand_name, user_id=user["id"])  # type: ignore[call-arg]
    if settings.environment == "dev":
        return repo.list_outreach(brand_name=brand_name, user_id="")  # type: ignore[call-arg]
    return []


@router.post("/outreach", response_model=OutreachTarget, status_code=201)
async def create_outreach_target(
    payload: OutreachCreateRequest,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> OutreachTarget:
    """Create or upsert a citation outreach target."""
    if not user and settings.environment != "dev":
        raise HTTPException(status_code=401, detail="Authentication required.")
    return repo.create_outreach(payload, user_id=user["id"] if user else "")  # type: ignore[call-arg]


@router.patch("/outreach/{target_id}", response_model=OutreachTarget)
async def update_outreach_target(
    target_id: str,
    payload: OutreachUpdateRequest,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> OutreachTarget:
    """Update an outreach target's pipeline status or notes."""
    if not user and settings.environment != "dev":
        raise HTTPException(status_code=401, detail="Authentication required.")
    uid = user["id"] if user else ""
    updated = repo.update_outreach(target_id, payload, user_id=uid)  # type: ignore[call-arg]
    if not updated:
        raise HTTPException(status_code=404, detail="Outreach target not found.")
    return updated


@router.delete("/outreach/{target_id}", status_code=204)
async def delete_outreach_target(
    target_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
    settings: Settings = Depends(get_app_settings),
    user: dict[str, str] | None = Depends(get_optional_user),
) -> Response:
    """Delete an outreach target."""
    if not user and settings.environment != "dev":
        raise HTTPException(status_code=401, detail="Authentication required.")
    uid = user["id"] if user else ""
    if not hasattr(repo, "delete_outreach") or not repo.delete_outreach(target_id, user_id=uid):  # type: ignore[call-arg]
        raise HTTPException(status_code=404, detail="Outreach target not found.")
    return Response(status_code=204)


class PromptSuggestRequest(BaseModel):
    """Payload for auto-discovering buyer prompts from a live site."""

    url: str = Field(..., min_length=3)
    brand_name: str = Field(..., min_length=1, max_length=120)
    industry: str = Field(default="", max_length=120)
    competitors: list[str] = Field(default_factory=list, max_length=8)


@router.post("/prompts/suggest")
async def suggest_prompts(
    payload: PromptSuggestRequest,
    settings: Settings = Depends(get_app_settings),
) -> dict[str, list[str]]:
    """Suggest buyer-intent prompts from the target site's HTML content."""
    normalized_url, _ = _normalize_quick_url(payload.url)
    try:
        await _ensure_public_url(normalized_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    audit = await audit_website(
        normalized_url,
        timeout_seconds=min(settings.http_timeout_seconds, 8.0),
        check_js_diff=False,
    )
    prompts = build_default_prompts(
        brand_name=payload.brand_name,
        industry=payload.industry,
        competitors=payload.competitors,
        audit=audit,
    )
    return {"prompts": prompts}


class ScheduleCreateRequest(BaseModel):
    """Payload to schedule recurring daily or weekly scans."""

    url: str = Field(..., min_length=3)
    brand_name: str = Field(..., min_length=1, max_length=120)
    monitor_crawl: bool = False
    cadence: str = Field(default="weekly", pattern="^(daily|weekly)$")


@router.get("/schedules")
async def list_schedules(
    repo: ScanRepository = Depends(get_scan_repository),
    user: dict[str, str] = Depends(require_current_user),
) -> list[dict[str, str]]:
    """List scheduled recurring scans owned by the authenticated user."""
    if not hasattr(repo, "list_schedules"):
        return []
    return repo.list_schedules(user["id"])  # type: ignore[no-any-return]


@router.post("/schedules", status_code=201, response_model=None)
async def create_schedule(
    payload: ScheduleCreateRequest,
    repo: ScanRepository = Depends(get_scan_repository),
    user: dict[str, str] = Depends(require_current_user),
) -> dict[str, str] | JSONResponse:
    """Create a recurring daily or weekly scan schedule."""
    if not hasattr(repo, "create_schedule"):
        raise HTTPException(status_code=501, detail="Schedules not supported by active repository.")

    normalized_url, _ = _normalize_quick_url(payload.url)
    try:
        await _ensure_public_url(normalized_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    tier = user.get("plan_tier", "free")
    ent = get_entitlements(tier)
    if payload.cadence == "daily" and tier in {"free", "starter"}:
        return JSONResponse(
            status_code=402,
            content={
                "detail": "Daily schedules require Growth or Agency plan.",
                "required_plan": "growth",
            },
        )
    if hasattr(repo, "list_schedules"):
        existing = repo.list_schedules(user["id"])
        from app.services.monitoring import site_key
        if any(site_key(row["url"])==site_key(normalized_url) for row in existing):
            raise HTTPException(409,"This page already has a schedule.")
        if len(existing) >= ent.max_brands:
            if tier in {"free", "starter"}:
                return JSONResponse(
                    status_code=402,
                    content={
                        "detail": f"Your {tier.capitalize()} plan includes up to {ent.max_brands} scheduled brand.",
                        "required_plan": "growth",
                    },
                )
            if tier == "growth":
                return JSONResponse(
                    status_code=402,
                    content={
                        "detail": f"Your Growth plan includes up to {ent.max_brands} scheduled brands.",
                        "required_plan": "agency",
                    },
                )
            raise HTTPException(
                status_code=400,
                detail=f"Your plan allows up to {ent.max_brands} scheduled brands.",
            )

    sid = f"sch_{uuid.uuid4().hex[:10]}"
    return repo.create_schedule(
        schedule_id=sid,
        user_id=user["id"],
        url=normalized_url,
        brand_name=payload.brand_name,
        cadence=payload.cadence,
        monitor_crawl=payload.monitor_crawl,
    )  # type: ignore[no-any-return]


@router.put("/schedules/{schedule_id}/digest")
async def update_digest(
    schedule_id: str,
    enabled: bool,
    repo: ScanRepository = Depends(get_scan_repository),
    user: dict[str, str] = Depends(require_current_user),
    settings: Settings = Depends(get_app_settings),
) -> dict[str, bool]:
    if enabled and not (settings.smtp_host.strip() or settings.resend_api_key.strip()):
        raise HTTPException(409, "Email delivery is not configured.")
    if not repo.set_digest(schedule_id, user["id"], enabled):
        raise HTTPException(404, "Schedule not found.")
    return {"enabled": enabled}


@router.delete("/schedules/{schedule_id}", status_code=204)
async def delete_schedule(
    schedule_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
    user: dict[str, str] = Depends(require_current_user),
) -> Response:
    """Delete a scheduled recurring scan owned by the authenticated user."""
    if not hasattr(repo, "delete_schedule"):
        raise HTTPException(status_code=501, detail="Schedules not supported by active repository.")
    if not repo.delete_schedule(schedule_id, user["id"]):
        raise HTTPException(status_code=404, detail="Schedule not found.")
    return Response(status_code=204)
