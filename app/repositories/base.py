"""Repository protocols for scan reports, prompt cache, trends, and outreach CRM."""

from __future__ import annotations

from typing import Protocol

from app.models import (
    BrandTrendPoint,
    OutreachCreateRequest,
    OutreachTarget,
    OutreachUpdateRequest,
    PromptProbeResult,
    ScanReport,
    ScanSummary,
)


class ScanRepository(Protocol):
    """Persistence contract for AISEO scans, prompt cache, trends, and outreach CRM."""

    def save(self, report: ScanReport) -> None: ...

    def get(self, scan_id: str) -> ScanReport | None: ...

    def list_recent(self, limit: int = 20) -> list[ScanSummary]: ...

    def delete(self, scan_id: str) -> bool: ...

    def list_brand_trends(self, brand_name: str, limit: int = 30) -> list[BrandTrendPoint]: ...

    def list_tracked_brands(self) -> list[str]: ...

    def get_cached_probe(
        self,
        engine: str,
        model: str,
        prompt: str,
        ttl_hours: int,
    ) -> PromptProbeResult | None: ...

    def set_cached_probe(
        self,
        engine: str,
        model: str,
        prompt: str,
        probe: PromptProbeResult,
    ) -> None: ...

    def upsert_outreach_from_report(self, report: ScanReport) -> None: ...

    def list_outreach(self, brand_name: str | None = None) -> list[OutreachTarget]: ...

    def create_outreach(self, req: OutreachCreateRequest) -> OutreachTarget: ...

    def update_outreach(self, target_id: str, req: OutreachUpdateRequest) -> OutreachTarget | None: ...
