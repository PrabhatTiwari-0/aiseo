"""Citation outreach CRM and recurring brand trend models."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

OutreachStatus = Literal["discovered", "pitched", "featured", "ignored"]
# 'answers' = cited by real AI answers; 'manual' = added by the user (or kept from simulated data).
OutreachSource = Literal["answers", "manual"]


class OutreachTarget(BaseModel):
    """A third-party citation URL tracked for off-site GEO outreach."""

    id: str
    brand_name: str
    domain: str
    url: str
    title: str = ""
    status: OutreachStatus = "discovered"
    notes: str = ""
    citation_count: int = 1
    last_scan_id: str = ""
    updated_at: str
    source: OutreachSource = "answers"


class OutreachCreateRequest(BaseModel):
    """Payload to manually add or upsert an outreach target."""

    brand_name: str = Field(..., min_length=1, max_length=120)
    url: str = Field(..., min_length=4)
    title: str = ""
    status: OutreachStatus = "discovered"
    notes: str = ""


class OutreachUpdateRequest(BaseModel):
    """Payload to update an outreach target's status or notes."""

    status: OutreachStatus | None = None
    notes: str | None = None


class BrandTrendPoint(BaseModel):
    """Single historical snapshot for a brand's visibility trend line."""

    scan_id: str
    created_at: str
    url: str
    overall_score: int
    readiness_score: int
    visibility_score: int | None = None
    mention_rate_pct: float
    mode: str
