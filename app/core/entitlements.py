"""Tier-based pricing entitlements and quota checks aligned with the OpticGEO pricing plans."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

PlanTier = Literal["free", "starter", "growth", "agency"]


@dataclass(frozen=True)
class PlanEntitlements:
    """Feature and quota limits for a subscription tier."""

    tier: PlanTier
    monthly_price_usd: int
    annual_price_usd: int
    max_brands: int
    max_prompts_per_scan: int
    monthly_scan_quota: int
    monthly_probe_quota: int
    allowed_engines: tuple[str, ...]
    allow_js_diff: bool
    allow_pdf_export: bool
    allow_outreach: bool
    allow_byok: bool


PLAN_LIMITS: dict[PlanTier, PlanEntitlements] = {
    "free": PlanEntitlements(
        tier="free",
        monthly_price_usd=0,
        annual_price_usd=0,
        max_brands=1,
        max_prompts_per_scan=3,
        monthly_scan_quota=5,
        monthly_probe_quota=15,
        allowed_engines=("gemini",),
        allow_js_diff=False,
        allow_pdf_export=False,
        allow_outreach=False,
        allow_byok=False,
    ),
    "starter": PlanEntitlements(
        tier="starter",
        monthly_price_usd=49,
        annual_price_usd=39,
        max_brands=1,
        max_prompts_per_scan=15,
        monthly_scan_quota=60,
        monthly_probe_quota=150,
        allowed_engines=("gemini", "perplexity"),
        allow_js_diff=False,
        allow_pdf_export=False,
        allow_outreach=True,
        allow_byok=False,
    ),
    "growth": PlanEntitlements(
        tier="growth",
        monthly_price_usd=149,
        annual_price_usd=119,
        max_brands=3,
        max_prompts_per_scan=50,
        monthly_scan_quota=300,
        monthly_probe_quota=500,
        allowed_engines=("gemini", "perplexity", "openai"),
        allow_js_diff=True,
        allow_pdf_export=True,
        allow_outreach=True,
        allow_byok=True,
    ),
    "agency": PlanEntitlements(
        tier="agency",
        monthly_price_usd=299,
        annual_price_usd=239,
        max_brands=25,
        max_prompts_per_scan=100,
        monthly_scan_quota=2000,
        monthly_probe_quota=1500,
        allowed_engines=("gemini", "perplexity", "openai"),
        allow_js_diff=True,
        allow_pdf_export=True,
        allow_outreach=True,
        allow_byok=True,
    ),
}


class EntitlementError(Exception):
    """Raised when a requested action exceeds the active plan's entitlements."""

    def __init__(self, reason: str, required_plan: PlanTier) -> None:
        super().__init__(reason)
        self.reason = reason
        self.required_plan = required_plan


def get_entitlements(tier: str) -> PlanEntitlements:
    """Return entitlements for a plan tier, defaulting safely to free."""
    if tier in PLAN_LIMITS:
        return PLAN_LIMITS[tier]  # type: ignore[index]
    return PLAN_LIMITS["free"]


def validate_scan_request(
    tier: str,
    engines: list[str],
    prompt_count: int,
    run_js_diff: bool,
    scans_used_this_month: int,
    probes_used_this_month: int = 0,
    has_byok: bool = False,
) -> None:
    """Validate scan parameters against the user's plan limits."""
    ent = get_entitlements(tier)
    bypass_quota = has_byok and ent.allow_byok

    if not bypass_quota and scans_used_this_month >= ent.monthly_scan_quota:
        next_tier: PlanTier = "starter" if ent.tier == "free" else "growth"
        raise EntitlementError(
            f"Monthly scan quota ({ent.monthly_scan_quota}) reached on {ent.tier} plan.",
            required_plan=next_tier,
        )

    planned_probes = prompt_count * max(1, len(engines))
    if not bypass_quota and (probes_used_this_month + planned_probes) > ent.monthly_probe_quota:
        next_tier = "starter" if ent.tier == "free" else "growth"
        raise EntitlementError(
            f"Monthly probe budget ({ent.monthly_probe_quota}) exceeded on {ent.tier} plan. Upgrade or use BYOK.",
            required_plan=next_tier,
        )

    if prompt_count > ent.max_prompts_per_scan:
        next_tier = "starter" if ent.tier == "free" else "growth"
        raise EntitlementError(
            f"{ent.tier.title()} plan allows up to {ent.max_prompts_per_scan} prompts per scan.",
            required_plan=next_tier,
        )

    disallowed = [e for e in engines if e not in ent.allowed_engines]
    if disallowed:
        required: PlanTier = "growth" if "openai" in disallowed else "starter"
        raise EntitlementError(
            f"Engine(s) {', '.join(disallowed)} require the {required.title()} plan.",
            required_plan=required,
        )

    if run_js_diff and not ent.allow_js_diff:
        raise EntitlementError(
            "Headless Chrome JS-vs-HTML diffing requires the Growth plan.",
            required_plan="growth",
        )
