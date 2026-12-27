"""Stripe checkout and reconciliation against current subscriptions, independent of event order."""

import hashlib
import hmac
import json
import time

import httpx
from fastapi import HTTPException

from app.core.config import Settings
from app.core.entitlements import PLAN_LIMITS

EVENTS = {
    "checkout.session.completed", "customer.subscription.created", "customer.subscription.updated",
    "customer.subscription.deleted", "customer.subscription.paused", "customer.subscription.resumed",
    "invoice.paid", "invoice.payment_failed", "checkout.session.async_payment_succeeded",
}


def verify_event(body: bytes, signature: str, secret: str) -> dict:
    fields = [part.strip().partition("=") for part in signature.split(",")]
    stamp = next((v for k, _, v in fields if k == "t"), "")
    if not stamp.isascii() or not stamp.isdigit() or len(stamp) > 12 or abs(time.time() - int(stamp)) > 300:
        raise HTTPException(400, "Invalid webhook timestamp.")
    expected = hmac.new(secret.encode(), stamp.encode() + b"." + body, hashlib.sha256).hexdigest()
    if not any(k == "v1" and v.isascii() and hmac.compare_digest(expected, v) for k, _, v in fields):
        raise HTTPException(400, "Invalid Stripe signature.")
    try:
        event = json.loads(body)
        if not isinstance(event["data"]["object"], dict) or not isinstance(event["type"], str):
            raise ValueError
        return event
    except (KeyError, TypeError, ValueError):
        raise HTTPException(400, "Invalid Stripe event.") from None


async def stripe(settings: Settings, path: str, *, data=None, params=None, key=None):
    headers = {"Idempotency-Key": key} if key else {}
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.request(
                "POST" if data is not None else "GET", f"https://api.stripe.com/v1/{path}",
                auth=(settings.stripe_secret_key.strip(), ""), headers=headers, data=data, params=params,
            )
            response.raise_for_status()
            return response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "Billing service unavailable. Please retry.") from None


def tier_for_subscription(sub: dict, prices: dict[str, str]) -> str:
    if sub["status"] not in {"active", "trialing"}:
        return "free"
    items = sub["items"]["data"]
    if len(items) != 1:
        raise HTTPException(503, "Unexpected subscription items.")
    price = items[0]["price"]
    for tier, plan in PLAN_LIMITS.items():
        if tier == "free":
            continue
        for interval, amount in (("month", plan.monthly_price_usd), ("year", plan.annual_price_usd * 12)):
            if (prices.get(f"{tier}_{interval}") == price["id"] and price["currency"] == "usd"
                    and price["unit_amount"] == amount * 100 and price["recurring"]["interval"] == interval
                    and price["recurring"].get("interval_count", 1) == 1):
                return tier
    raise HTTPException(503, "Unrecognized subscription price. Check billing configuration.")


async def reconcile(settings: Settings, repo, customer: str) -> None:
    # Only the customer created by this account's authenticated checkout can change its plan.
    user = repo.billing_user(customer)
    if not user:
        return
    result = await stripe(settings, "subscriptions", params={"customer": customer, "status": "all", "limit": 100})
    if result["has_more"]:
        raise HTTPException(503, "Subscription history needs review.")
    current = [s for s in result["data"] if s["status"] not in {"canceled", "incomplete_expired"}]
    tiers = [tier_for_subscription(s, settings.stripe_prices) for s in current]
    tier = next((t for t in reversed(PLAN_LIMITS) if t in tiers), "free")
    if not repo.sync_subscription(customer, user["billing_revision"], tier, bool(current)):
        raise HTTPException(503, "Concurrent billing change. Retry event.")
