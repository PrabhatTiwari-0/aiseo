"""Action plan models: what to fix next, and live re-checks of those fixes."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.models.audit import ScoreComponent

ActionCategory = Literal["crawlers", "rendering", "schema", "llms_txt", "content"]
FixKey = Literal[
    "robots_txt_snippet",
    "llms_txt",
    "json_ld_organization",
    "json_ld_product_or_app",
    "json_ld_faq",
    "answer_first_rewrites",
]


class ActionStatusRecord(BaseModel):
    """Persisted progress for one action on one scan."""

    category: ActionCategory
    done: bool = False
    verified: ScoreComponent | None = None
    verified_at: str | None = None


class ActionItem(BaseModel):
    """One prioritized fix, tied to the readiness area it improves."""

    category: ActionCategory
    title: str
    why: str = Field(description="What the scan found in this area.")
    steps: list[str]
    effort: str
    readiness_points: int = Field(description="Readiness points available (max minus earned at scan time).")
    overall_points: int = Field(description="Approximate overall-score gain if fully fixed.")
    fix_keys: list[FixKey] = Field(default_factory=list)
    earned_at_scan: int
    max_points: int
    done: bool = False
    verified: ScoreComponent | None = None
    verified_at: str | None = None
    status: Literal["todo", "done", "improved", "verified"] = "todo"


class ActionPlan(BaseModel):
    """Ordered fixes for a scan plus the readiness score implied by live re-checks."""

    scan_id: str
    can_verify: bool
    readiness_score: int
    verified_readiness_score: int = Field(
        description="Scan-time readiness with every re-checked area replaced by its live result."
    )
    estimated_overall_score: int = Field(
        description="Overall score using verified readiness and the scan's (unchanged) visibility."
    )
    overall_score: int
    items: list[ActionItem]


class ActionDoneUpdate(BaseModel):
    done: bool


class VerifyRequest(BaseModel):
    categories: list[ActionCategory] | None = Field(
        default=None, description="Areas to re-check; omit to re-check every action in the plan."
    )


class VerifyResult(BaseModel):
    category: ActionCategory
    before: int
    after: ScoreComponent


class VerifyResponse(BaseModel):
    plan: ActionPlan
    results: list[VerifyResult]
    fetch_error: str | None = None
    checked_at: str
