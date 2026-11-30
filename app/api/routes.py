"""Thin HTTP endpoints delegating business logic to ScanService and ScanRepository."""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import PlainTextResponse, StreamingResponse

from app.api.dependencies import get_app_settings, get_scan_repository, get_scan_service
from app.core.config import Settings
from app.models import (
    ActionCategory,
    ActionDoneUpdate,
    ActionPlan,
    BrandTrendPoint,
    FollowupProbeRequest,
    GraphPayload,
    OutreachCreateRequest,
    OutreachTarget,
    OutreachUpdateRequest,
    ScanReport,
    ScanRequest,
    ScanSummary,
    VerifyRequest,
    VerifyResponse,
)
from app.repositories import ScanRepository
from app.services.generators import render_markdown_report
from app.services.graph import build_citation_graph, build_kova_sandbox_report
from app.services.pdf_exporter import render_pdf_report
from app.services.scan_service import SandboxReadOnlyError, ScanService

router = APIRouter(prefix="/api", tags=["aiseo"])


@router.get("/health")
async def health_check(settings: Settings = Depends(get_app_settings)) -> dict[str, object]:
    """Return service status and configured AI engine keys."""
    return {
        "status": "ok",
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


@router.post("/scan", response_model=ScanReport)
async def run_scan(
    payload: ScanRequest,
    service: ScanService = Depends(get_scan_service),
) -> ScanReport:
    """Run technical audit, multi-engine visibility probe, and GEO fix generation."""
    try:
        return await service.execute_scan(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Scan execution failed: {exc}") from exc


@router.post("/scan/stream")
async def stream_scan(
    payload: ScanRequest,
    service: ScanService = Depends(get_scan_service),
) -> StreamingResponse:
    """Stream scan progress events over Server-Sent Events (SSE)."""

    async def event_generator():
        try:
            async for event_name, data in service.stream_scan(payload):
                yield f"event: {event_name}\ndata: {json.dumps(data)}\n\n"
        except Exception as exc:  # noqa: BLE001 — emit structured SSE error event to client
            yield f"event: error\ndata: {json.dumps({'detail': str(exc)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/scans", response_model=list[ScanSummary])
async def list_scans(
    limit: int = 20,
    repo: ScanRepository = Depends(get_scan_repository),
) -> list[ScanSummary]:
    """List recent saved AISEO scans."""
    return repo.list_recent(limit=max(1, min(limit, 100)))


@router.get("/scans/{scan_id}", response_model=ScanReport)
async def get_scan(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
) -> ScanReport:
    """Retrieve a full saved scan report by ID."""
    report = repo.get(scan_id)
    if not report:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    return report


@router.get("/scans/{scan_id}/graph", response_model=GraphPayload)
async def get_scan_graph(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
) -> GraphPayload:
    """Return 3D citation constellation nodes and links for a saved scan."""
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
) -> dict[str, object]:
    """Probe one additional buyer prompt against an existing scan or the sandbox."""
    result = await service.probe_followup(scan_id, payload)
    if result is None:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    report, graph = result
    return {"report": report.model_dump(), "graph": graph.model_dump()}


@router.get("/scans/{scan_id}/actions", response_model=ActionPlan)
async def get_action_plan(
    scan_id: str,
    service: ScanService = Depends(get_scan_service),
) -> ActionPlan:
    """Prioritized fixes for a scan with saved progress and live re-check results."""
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
) -> ActionPlan:
    """Mark one action as done (self-reported) or not done."""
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
) -> VerifyResponse:
    """Re-run the free site checks against the live site for some or all actions."""
    try:
        result = await service.verify_actions(scan_id, payload.categories)
    except SandboxReadOnlyError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if result is None:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    return result


@router.delete("/scans/{scan_id}", status_code=204)
async def delete_scan(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
) -> Response:
    """Delete a saved scan report."""
    if not repo.delete(scan_id):
        raise HTTPException(status_code=404, detail="Scan report not found.")
    return Response(status_code=204)


@router.get("/scans/{scan_id}/report.md", response_class=PlainTextResponse)
async def download_markdown_report(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
) -> PlainTextResponse:
    """Export a saved scan as a downloadable Markdown client gap report."""
    report = build_kova_sandbox_report() if scan_id == "kova-sandbox" else repo.get(scan_id)
    if not report:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    md = render_markdown_report(report)
    filename = f"aiseo-{report.brand_name.lower().replace(' ', '-')}-{scan_id}.md"
    return PlainTextResponse(
        content=md,
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/scans/{scan_id}/report.pdf")
async def download_pdf_report(
    scan_id: str,
    repo: ScanRepository = Depends(get_scan_repository),
) -> Response:
    """Export a saved scan as a branded client-ready PDF Gap Report."""
    report = build_kova_sandbox_report() if scan_id == "kova-sandbox" else repo.get(scan_id)
    if not report:
        raise HTTPException(status_code=404, detail="Scan report not found.")
    pdf_bytes = render_pdf_report(report)
    filename = f"aiseo-{report.brand_name.lower().replace(' ', '-')}-{scan_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/brands", response_model=list[str])
async def list_tracked_brands(repo: ScanRepository = Depends(get_scan_repository)) -> list[str]:
    """List distinct brand names with saved scan history."""
    return repo.list_tracked_brands()


@router.get("/brands/{brand_name}/trends", response_model=list[BrandTrendPoint])
async def get_brand_trends(
    brand_name: str,
    limit: int = 30,
    repo: ScanRepository = Depends(get_scan_repository),
) -> list[BrandTrendPoint]:
    """Return chronological readiness and visibility score trends for a brand."""
    return repo.list_brand_trends(brand_name=brand_name, limit=max(1, min(limit, 100)))


@router.get("/outreach", response_model=list[OutreachTarget])
async def list_outreach_targets(
    brand_name: str | None = None,
    repo: ScanRepository = Depends(get_scan_repository),
) -> list[OutreachTarget]:
    """List third-party citation outreach targets (optionally filtered by brand)."""
    return repo.list_outreach(brand_name=brand_name)


@router.post("/outreach", response_model=OutreachTarget, status_code=201)
async def create_outreach_target(
    payload: OutreachCreateRequest,
    repo: ScanRepository = Depends(get_scan_repository),
) -> OutreachTarget:
    """Create or upsert a citation outreach target."""
    return repo.create_outreach(payload)


@router.patch("/outreach/{target_id}", response_model=OutreachTarget)
async def update_outreach_target(
    target_id: str,
    payload: OutreachUpdateRequest,
    repo: ScanRepository = Depends(get_scan_repository),
) -> OutreachTarget:
    """Update an outreach target's pipeline status or notes."""
    updated = repo.update_outreach(target_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Outreach target not found.")
    return updated
