"""SQLite implementation of ScanRepository (scans, prompt cache, trends, outreach CRM)."""

from __future__ import annotations

import hashlib
import sqlite3
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import urlparse

from app.models import (
    ActionStatusRecord,
    BrandTrendPoint,
    OutreachCreateRequest,
    OutreachTarget,
    OutreachUpdateRequest,
    PromptProbeResult,
    ScanReport,
    ScanSummary,
    ScoreComponent,
)


class SQLiteScanRepository:
    """Stores scans, prompt cache entries, and outreach targets in local SQLite."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS scans (
                    id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    url TEXT NOT NULL,
                    brand_name TEXT NOT NULL,
                    overall_score INTEGER NOT NULL,
                    readiness_score INTEGER NOT NULL,
                    visibility_score INTEGER NOT NULL,
                    mode TEXT NOT NULL,
                    report_json TEXT NOT NULL
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_scans_created_at ON scans(created_at DESC)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_scans_brand ON scans(LOWER(brand_name), created_at ASC)"
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS prompt_cache (
                    cache_key TEXT PRIMARY KEY,
                    engine TEXT NOT NULL,
                    model TEXT NOT NULL,
                    prompt TEXT NOT NULL,
                    cached_at TEXT NOT NULL,
                    probe_json TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS outreach_targets (
                    id TEXT PRIMARY KEY,
                    brand_name TEXT NOT NULL,
                    domain TEXT NOT NULL,
                    url TEXT NOT NULL,
                    title TEXT NOT NULL,
                    status TEXT NOT NULL,
                    notes TEXT NOT NULL,
                    citation_count INTEGER NOT NULL,
                    last_scan_id TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_outreach_brand ON outreach_targets(LOWER(brand_name))"
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS action_status (
                    scan_id TEXT NOT NULL,
                    category TEXT NOT NULL,
                    done INTEGER NOT NULL DEFAULT 0,
                    verified_json TEXT,
                    verified_at TEXT,
                    PRIMARY KEY (scan_id, category)
                )
                """
            )

    def save(self, report: ScanReport) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO scans (
                    id, created_at, url, brand_name, overall_score,
                    readiness_score, visibility_score, mode, report_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    report.id,
                    report.created_at,
                    report.url,
                    report.brand_name,
                    report.overall_score,
                    report.technical_audit.readiness_score,
                    report.visibility.visibility_score,
                    report.visibility.mode,
                    report.model_dump_json(),
                ),
            )
        self.upsert_outreach_from_report(report)

    def get(self, scan_id: str) -> ScanReport | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT report_json FROM scans WHERE id = ?", (scan_id,)
            ).fetchone()
        if not row:
            return None
        return ScanReport.model_validate_json(row["report_json"])

    def list_recent(self, limit: int = 20) -> list[ScanSummary]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, created_at, url, brand_name, overall_score,
                       readiness_score, visibility_score, mode
                FROM scans
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        return [ScanSummary(**dict(row)) for row in rows]

    def delete(self, scan_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM scans WHERE id = ?", (scan_id,))
            conn.execute("DELETE FROM action_status WHERE scan_id = ?", (scan_id,))
        return cur.rowcount > 0

    # -- Action plan progress -------------------------------------------------

    def get_action_statuses(self, scan_id: str) -> dict[str, ActionStatusRecord]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT category, done, verified_json, verified_at FROM action_status WHERE scan_id = ?",
                (scan_id,),
            ).fetchall()
        return {
            row["category"]: ActionStatusRecord(
                category=row["category"],
                done=bool(row["done"]),
                verified=(
                    ScoreComponent.model_validate_json(row["verified_json"])
                    if row["verified_json"]
                    else None
                ),
                verified_at=row["verified_at"],
            )
            for row in rows
        }

    def set_action_done(self, scan_id: str, category: str, done: bool) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO action_status (scan_id, category, done) VALUES (?, ?, ?)
                ON CONFLICT(scan_id, category) DO UPDATE SET done = excluded.done
                """,
                (scan_id, category, int(done)),
            )

    def save_action_verification(
        self, scan_id: str, component: ScoreComponent, checked_at: str
    ) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO action_status (scan_id, category, verified_json, verified_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(scan_id, category) DO UPDATE SET
                    verified_json = excluded.verified_json,
                    verified_at = excluded.verified_at
                """,
                (scan_id, component.category, component.model_dump_json(), checked_at),
            )

    def list_brand_trends(self, brand_name: str, limit: int = 30) -> list[BrandTrendPoint]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, created_at, url, overall_score, readiness_score,
                       visibility_score, mode, report_json
                FROM scans
                WHERE LOWER(brand_name) = LOWER(?)
                ORDER BY created_at ASC
                LIMIT ?
                """,
                (brand_name.strip(), limit),
            ).fetchall()

        points: list[BrandTrendPoint] = []
        for row in rows:
            report = ScanReport.model_validate_json(row["report_json"])
            points.append(
                BrandTrendPoint(
                    scan_id=row["id"],
                    created_at=row["created_at"],
                    url=row["url"],
                    overall_score=row["overall_score"],
                    readiness_score=row["readiness_score"],
                    visibility_score=row["visibility_score"],
                    mention_rate_pct=report.visibility.mention_rate_pct,
                    mode=row["mode"],
                )
            )
        return points

    def list_tracked_brands(self) -> list[str]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT DISTINCT brand_name FROM scans ORDER BY LOWER(brand_name) ASC"
            ).fetchall()
        return [str(r["brand_name"]) for r in rows]

    @staticmethod
    def _make_cache_key(engine: str, model: str, prompt: str) -> str:
        normalized = f"{engine.lower()}::{model.lower()}::{' '.join(prompt.lower().split())}"
        return hashlib.sha256(normalized.encode("utf-8")).hexdigest()

    def get_cached_probe(
        self,
        engine: str,
        model: str,
        prompt: str,
        ttl_hours: int,
    ) -> PromptProbeResult | None:
        if ttl_hours <= 0:
            return None
        key = self._make_cache_key(engine, model, prompt)
        with self._connect() as conn:
            row = conn.execute(
                "SELECT cached_at, probe_json FROM prompt_cache WHERE cache_key = ?", (key,)
            ).fetchone()
        if not row:
            return None

        cached_at = datetime.fromisoformat(row["cached_at"])
        if datetime.now(UTC) - cached_at > timedelta(hours=ttl_hours):
            return None

        probe = PromptProbeResult.model_validate_json(row["probe_json"])
        probe.cached = True
        return probe

    def set_cached_probe(
        self,
        engine: str,
        model: str,
        prompt: str,
        probe: PromptProbeResult,
    ) -> None:
        if probe.mode == "demo" or probe.error:
            return
        key = self._make_cache_key(engine, model, prompt)
        now = datetime.now(UTC).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO prompt_cache (
                    cache_key, engine, model, prompt, cached_at, probe_json
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (key, engine, model, prompt, now, probe.model_dump_json()),
            )

    @staticmethod
    def _make_outreach_id(brand_name: str, url: str) -> str:
        raw = f"{brand_name.strip().lower()}::{url.strip()}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]

    def upsert_outreach_from_report(self, report: ScanReport) -> None:
        now = datetime.now(UTC).isoformat()
        brand_domain = urlparse(report.url).netloc.lower().removeprefix("www.")
        url_counts: dict[str, tuple[str, str, int]] = {}

        for probe in report.visibility.prompt_results:
            for src in probe.cited_sources:
                if src.domain.lower() == brand_domain:
                    continue
                if src.url in url_counts:
                    dom, title, cnt = url_counts[src.url]
                    url_counts[src.url] = (dom, title, cnt + 1)
                else:
                    url_counts[src.url] = (src.domain, src.title, 1)

        with self._connect() as conn:
            for url, (domain, title, count) in url_counts.items():
                oid = self._make_outreach_id(report.brand_name, url)
                existing = conn.execute(
                    "SELECT status, notes, citation_count FROM outreach_targets WHERE id = ?",
                    (oid,),
                ).fetchone()
                if existing:
                    conn.execute(
                        """
                        UPDATE outreach_targets
                        SET citation_count = ?, last_scan_id = ?, updated_at = ?
                        WHERE id = ?
                        """,
                        (max(existing["citation_count"], count), report.id, now, oid),
                    )
                else:
                    conn.execute(
                        """
                        INSERT INTO outreach_targets (
                            id, brand_name, domain, url, title, status,
                            notes, citation_count, last_scan_id, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            oid,
                            report.brand_name,
                            domain,
                            url,
                            title or domain,
                            "discovered",
                            "",
                            count,
                            report.id,
                            now,
                        ),
                    )

    def list_outreach(self, brand_name: str | None = None) -> list[OutreachTarget]:
        with self._connect() as conn:
            if brand_name:
                rows = conn.execute(
                    """
                    SELECT * FROM outreach_targets
                    WHERE LOWER(brand_name) = LOWER(?)
                    ORDER BY citation_count DESC, updated_at DESC
                    """,
                    (brand_name.strip(),),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM outreach_targets ORDER BY citation_count DESC, updated_at DESC"
                ).fetchall()
        return [OutreachTarget(**dict(r)) for r in rows]

    def create_outreach(self, req: OutreachCreateRequest) -> OutreachTarget:
        oid = self._make_outreach_id(req.brand_name, req.url)
        domain = urlparse(req.url).netloc.lower().removeprefix("www.") or "unknown"
        now = datetime.now(UTC).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO outreach_targets (
                    id, brand_name, domain, url, title, status,
                    notes, citation_count, last_scan_id, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (oid, req.brand_name, domain, req.url, req.title or domain, req.status, req.notes, 1, "", now),
            )
            row = conn.execute("SELECT * FROM outreach_targets WHERE id = ?", (oid,)).fetchone()
        return OutreachTarget(**dict(row))

    def update_outreach(self, target_id: str, req: OutreachUpdateRequest) -> OutreachTarget | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM outreach_targets WHERE id = ?", (target_id,)).fetchone()
            if not row:
                return None
            new_status = req.status if req.status is not None else row["status"]
            new_notes = req.notes if req.notes is not None else row["notes"]
            now = datetime.now(UTC).isoformat()
            conn.execute(
                "UPDATE outreach_targets SET status = ?, notes = ?, updated_at = ? WHERE id = ?",
                (new_status, new_notes, now, target_id),
            )
            updated = conn.execute("SELECT * FROM outreach_targets WHERE id = ?", (target_id,)).fetchone()
        return OutreachTarget(**dict(updated))
