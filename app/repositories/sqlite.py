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

# Older versions pre-filled new outreach rows with this note; such rows were never edited.
LEGACY_OUTREACH_PLACEHOLDER = "Update status or add outreach notes"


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
            conn.executescript("""
                CREATE TABLE IF NOT EXISTS diagnostics (
                  scan_id TEXT PRIMARY KEY, started REAL DEFAULT 0, status TEXT DEFAULT 'idle',
                  done INTEGER DEFAULT 0, result TEXT, token TEXT UNIQUE, origin TEXT
                );
                CREATE TABLE IF NOT EXISTS vitals (
                  scan_id TEXT, name TEXT, device TEXT, metric_id TEXT, value REAL, at REAL,
                  PRIMARY KEY(scan_id,name,metric_id)
                );
                CREATE INDEX IF NOT EXISTS vitals_window ON vitals(scan_id,at);
            """)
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
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    email TEXT NOT NULL UNIQUE,
                    name TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    plan_tier TEXT NOT NULL DEFAULT 'free',
                    stripe_customer_id TEXT NOT NULL DEFAULT '',
                    token_version INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute("""CREATE TABLE IF NOT EXISTS daily_counts (
                day TEXT, event TEXT, total INTEGER NOT NULL, PRIMARY KEY(day, event))""")
            user_cols = {row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
            for column in ("subscription_open", "billing_revision"):
                if column not in user_cols:
                    conn.execute(f"ALTER TABLE users ADD COLUMN {column} INTEGER NOT NULL DEFAULT 0")
            conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_stripe_customer ON users(stripe_customer_id) WHERE stripe_customer_id != ''")
            if "token_version" not in user_cols:
                conn.execute("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS usage_ledger (
                    user_id TEXT NOT NULL,
                    period_ym TEXT NOT NULL,
                    scans_used INTEGER NOT NULL DEFAULT 0,
                    probes_used INTEGER NOT NULL DEFAULT 0,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (user_id, period_ym)
                )
                """
            )
            cols = {row["name"] for row in conn.execute("PRAGMA table_info(scans)").fetchall()}
            if "user_id" not in cols:
                conn.execute("ALTER TABLE scans ADD COLUMN user_id TEXT NOT NULL DEFAULT ''")
            if "is_public" not in cols:
                conn.execute("ALTER TABLE scans ADD COLUMN is_public INTEGER NOT NULL DEFAULT 0")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_scans_user ON scans(user_id, created_at DESC)")
            outreach_cols = {row["name"] for row in conn.execute("PRAGMA table_info(outreach_targets)").fetchall()}
            if "user_id" not in outreach_cols:
                conn.execute("ALTER TABLE outreach_targets ADD COLUMN user_id TEXT NOT NULL DEFAULT ''")
            if "source" not in outreach_cols:
                # 'answers' = seeded from real AI answer citations; 'manual' = added or kept by the user.
                conn.execute("ALTER TABLE outreach_targets ADD COLUMN source TEXT NOT NULL DEFAULT 'answers'")
            # Rows seeded from answers always carry the scan id; a row with no scan behind it was
            # added by hand (including rows created before the source column existed).
            conn.execute("UPDATE outreach_targets SET source = 'manual' WHERE last_scan_id = '' AND source != 'manual'")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_outreach_user ON outreach_targets(user_id, LOWER(brand_name))")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS scheduled_scans (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL DEFAULT '',
                    url TEXT NOT NULL,
                    brand_name TEXT NOT NULL,
                    cadence TEXT NOT NULL DEFAULT 'weekly',
                    next_run_at TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            schedule_cols = {row["name"] for row in conn.execute("PRAGMA table_info(scheduled_scans)")}
            from app.services.monitoring import initialize
            initialize(conn)
            for column in ("digest", "last_digest_at", "last_digest_score", "monitor_crawl", "last_result", "last_check"):
                if column not in schedule_cols:
                    conn.execute(f"ALTER TABLE scheduled_scans ADD COLUMN {column} TEXT NOT NULL DEFAULT ''")
            conn.execute("DELETE FROM scheduled_scans WHERE TRIM(user_id) = ''")
            # Backfill legacy demo-only scans so overall == readiness and visibility_score is null (-1)
            legacy_demo = conn.execute(
                "SELECT id, readiness_score, report_json FROM scans WHERE mode = 'demo' AND visibility_score != -1"
            ).fetchall()
            for row in legacy_demo:
                try:
                    rep = ScanReport.model_validate_json(row["report_json"])
                    rep.visibility.visibility_score = None
                    rep.overall_score = int(row["readiness_score"])
                    conn.execute(
                        "UPDATE scans SET overall_score = ?, visibility_score = -1, report_json = ? WHERE id = ?",
                        (rep.overall_score, rep.model_dump_json(), row["id"]),
                    )
                except Exception:
                    conn.execute(
                        "UPDATE scans SET overall_score = readiness_score, visibility_score = -1 WHERE id = ?",
                        (row["id"],),
                    )
            # Outreach rows that came from simulated answers or the example report.
            # "Unedited" includes the placeholder note older versions wrote into new rows.
            unedited = (
                "status = 'discovered' AND (TRIM(notes) = '' OR notes LIKE ?)"
            )
            from_simulated = """(
                    last_scan_id = 'kova-sandbox'
                    OR LOWER(brand_name) = 'kova crm'
                    OR last_scan_id IN (SELECT id FROM scans WHERE mode = 'demo')
                )"""
            conn.execute(
                f"DELETE FROM outreach_targets WHERE {unedited} AND {from_simulated}",
                (LEGACY_OUTREACH_PLACEHOLDER + "%",),
            )
            # Rows the user worked on (pitched, notes) are kept, but simulated answers never
            # cited them for real: show them as added manually, with no citation count.
            conn.execute(
                f"""
                UPDATE outreach_targets SET source = 'manual', citation_count = 0
                WHERE NOT ({unedited}) AND {from_simulated}
                  AND (source != 'manual' OR citation_count != 0)
                """,
                (LEGACY_OUTREACH_PLACEHOLDER + "%",),
            )
            # Remove any legacy outreach rows that point at the scanned brand's own domain
            scan_rows = conn.execute("SELECT id, url FROM scans").fetchall()
            for srow in scan_rows:
                bdom = (urlparse(srow["url"]).hostname or "").lower().removeprefix("www.")
                if bdom:
                    conn.execute(
                        "DELETE FROM outreach_targets WHERE last_scan_id = ? AND LOWER(REPLACE(domain, 'www.', '')) = ?",
                        (srow["id"], bdom),
                    )

    def assign_scan_owner(self, scan_id: str, user_id: str, source: str = "manual") -> str | None:
        """Associate a saved scan with an authenticated user."""
        with self._connect() as conn:
            from app.services.monitoring import record_page
            conn.execute("UPDATE scans SET user_id = ? WHERE id = ?", (user_id, scan_id))
            return record_page(conn,scan_id,source)

    @staticmethod
    def _decode_visibility(val: int | None) -> int | None:
        return None if val is None or val < 0 else val

    def list_recent_for_user(self, user_id: str, limit: int = 20) -> list[ScanSummary]:
        """List recent scans owned by a specific user."""
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, created_at, url, brand_name, overall_score,
                       readiness_score, visibility_score, mode
                FROM scans
                WHERE user_id = ?
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (user_id, limit),
            ).fetchall()
        return [
            ScanSummary(**{**dict(row), "visibility_score": self._decode_visibility(row["visibility_score"])})
            for row in rows
        ]

    def get_scan_owner(self, scan_id: str) -> str:
        """Return the owning user_id for a scan (empty string if anonymous)."""
        with self._connect() as conn:
            row = conn.execute("SELECT user_id FROM scans WHERE id = ?", (scan_id,)).fetchone()
        return str(row["user_id"]) if row else ""

    def set_scan_public(self, scan_id: str, is_public: bool = True) -> bool:
        """Mark a scan as publicly shareable (opt-in for scorecards)."""
        with self._connect() as conn:
            cur = conn.execute("UPDATE scans SET is_public = ? WHERE id = ?", (1 if is_public else 0, scan_id))
        return cur.rowcount > 0

    def is_scan_public(self, scan_id: str) -> bool:
        """Return True if a scan has been explicitly marked public."""
        with self._connect() as conn:
            row = conn.execute("SELECT is_public FROM scans WHERE id = ?", (scan_id,)).fetchone()
        return bool(row and int(row["is_public"]) == 1)

    def save(self, report: ScanReport) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO scans (
                    id, created_at, url, brand_name, overall_score,
                    readiness_score, visibility_score, mode, report_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    created_at = excluded.created_at,
                    url = excluded.url,
                    brand_name = excluded.brand_name,
                    overall_score = excluded.overall_score,
                    readiness_score = excluded.readiness_score,
                    visibility_score = excluded.visibility_score,
                    mode = excluded.mode,
                    report_json = excluded.report_json
                """,
                (
                    report.id,
                    report.created_at,
                    report.url,
                    report.brand_name,
                    report.overall_score,
                    report.technical_audit.readiness_score,
                    report.visibility.visibility_score if report.visibility.visibility_score is not None else -1,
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
        return [
            ScanSummary(**{**dict(row), "visibility_score": self._decode_visibility(row["visibility_score"])})
            for row in rows
        ]

    def delete(self, scan_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM scans WHERE id = ?", (scan_id,))
            conn.execute("UPDATE observations SET alert='',previous=NULL WHERE previous IN (SELECT id FROM observations WHERE scan_id=?)", (scan_id,))
            conn.execute("DELETE FROM observations WHERE scan_id=?", (scan_id,))
            conn.execute("DELETE FROM diagnostics WHERE scan_id=?", (scan_id,))
            conn.execute("DELETE FROM vitals WHERE scan_id=?", (scan_id,))
            conn.execute("DELETE FROM action_status WHERE scan_id = ?", (scan_id,))
            conn.execute("DELETE FROM outreach_targets WHERE last_scan_id = ?", (scan_id,))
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

    def list_brand_trends(
        self, brand_name: str, limit: int = 30, user_id: str | None = None
    ) -> list[BrandTrendPoint]:
        with self._connect() as conn:
            if user_id is None:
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
            else:
                rows = conn.execute(
                    """
                    SELECT id, created_at, url, overall_score, readiness_score,
                           visibility_score, mode, report_json
                    FROM scans
                    WHERE LOWER(brand_name) = LOWER(?) AND user_id = ?
                    ORDER BY created_at ASC
                    LIMIT ?
                    """,
                    (brand_name.strip(), user_id, limit),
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
                    visibility_score=self._decode_visibility(row["visibility_score"]),
                    mention_rate_pct=report.visibility.mention_rate_pct,
                    mode=row["mode"],
                )
            )
        return points

    def list_tracked_brands(self, user_id: str | None = None) -> list[str]:
        with self._connect() as conn:
            if user_id is None:
                rows = conn.execute(
                    "SELECT DISTINCT brand_name FROM scans ORDER BY LOWER(brand_name) ASC"
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT DISTINCT brand_name FROM scans WHERE user_id = ? ORDER BY LOWER(brand_name) ASC",
                    (user_id,),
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
        if report.id == "kova-sandbox":
            return
        now = datetime.now(UTC).isoformat()
        brand_domain = urlparse(report.url).netloc.lower().removeprefix("www.")
        url_counts: dict[str, tuple[str, str, int]] = {}

        for probe in report.visibility.prompt_results:
            if probe.mode == "demo":
                continue
            for src in probe.cited_sources:
                src_dom = src.domain.lower().removeprefix("www.")
                if not src_dom or src_dom == brand_domain:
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
                        SET citation_count = ?, last_scan_id = ?, updated_at = ?, source = 'answers'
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

    def list_outreach(
        self, brand_name: str | None = None, user_id: str | None = None
    ) -> list[OutreachTarget]:
        clauses: list[str] = []
        params: list[object] = []
        if brand_name:
            clauses.append("LOWER(brand_name) = LOWER(?)")
            params.append(brand_name.strip())
        if user_id is not None:
            clauses.append("user_id = ?")
            params.append(user_id)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        with self._connect() as conn:
            rows = conn.execute(
                f"SELECT * FROM outreach_targets {where} ORDER BY citation_count DESC, updated_at DESC",
                tuple(params),
            ).fetchall()
        return [OutreachTarget(**dict(r)) for r in rows]

    def assign_outreach_owner(self, scan_id: str, user_id: str) -> None:
        with self._connect() as conn:
            conn.execute("UPDATE outreach_targets SET user_id = ? WHERE last_scan_id = ?", (user_id, scan_id))

    def delete_outreach(self, target_id: str, user_id: str | None = None) -> bool:
        with self._connect() as conn:
            if user_id is not None:
                cur = conn.execute(
                    "DELETE FROM outreach_targets WHERE id = ? AND user_id = ?",
                    (target_id, user_id),
                )
            else:
                cur = conn.execute("DELETE FROM outreach_targets WHERE id = ?", (target_id,))
        return cur.rowcount > 0

    def create_outreach(self, req: OutreachCreateRequest, user_id: str = "") -> OutreachTarget:
        oid = self._make_outreach_id(f"{user_id}::{req.brand_name}", req.url)
        domain = urlparse(req.url).netloc.lower().removeprefix("www.") or "unknown"
        now = datetime.now(UTC).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO outreach_targets (
                    id, brand_name, domain, url, title, status,
                    notes, citation_count, last_scan_id, updated_at, user_id, source
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual')
                """,
                (oid, req.brand_name, domain, req.url, req.title or domain, req.status, req.notes, 0, "", now, user_id),
            )
            row = conn.execute("SELECT * FROM outreach_targets WHERE id = ?", (oid,)).fetchone()
        return OutreachTarget(**dict(row))

    def update_outreach(
        self, target_id: str, req: OutreachUpdateRequest, user_id: str | None = None
    ) -> OutreachTarget | None:
        with self._connect() as conn:
            if user_id is not None:
                row = conn.execute(
                    "SELECT * FROM outreach_targets WHERE id = ? AND user_id = ?",
                    (target_id, user_id),
                ).fetchone()
            else:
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

    def create_user(self, user_id: str, email: str, name: str, password_hash: str) -> dict[str, str]:
        """Insert a new user record on the free tier."""
        now = datetime.now(UTC).isoformat()
        clean_email = email.strip().lower()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO users (id, email, name, password_hash, plan_tier, stripe_customer_id, created_at)
                VALUES (?, ?, ?, ?, 'free', '', ?)
                """,
                (user_id, clean_email, name.strip(), password_hash, now),
            )
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row)

    def get_user_by_email(self, email: str) -> dict[str, str] | None:
        """Fetch a user row by normalized email."""
        clean_email = email.strip().lower()
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE email = ?", (clean_email,)).fetchone()
        return dict(row) if row else None

    def get_user_by_id(self, user_id: str) -> dict[str, str] | None:
        """Fetch a user row by ID."""
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None

    def count_event(self, event: str) -> None:
        with self._connect() as conn:
            conn.execute("""INSERT INTO daily_counts VALUES(date('now'), ?, 1)
                            ON CONFLICT(day, event) DO UPDATE SET total=total+1""", (event,))

    def bind_customer(self, uid: str, customer: str) -> str:
        with self._connect() as conn:
            conn.execute("UPDATE users SET stripe_customer_id=? WHERE id=? AND stripe_customer_id=''",
                         (customer, uid))
            return conn.execute("SELECT stripe_customer_id FROM users WHERE id=?", (uid,)).fetchone()[0]

    def billing_user(self, customer: str):
        with self._connect() as conn:
            return conn.execute("SELECT billing_revision FROM users WHERE stripe_customer_id=? AND stripe_customer_id!=''",
                                (customer,)).fetchone()

    def sync_subscription(self, customer: str, revision: int, tier: str, opened: bool) -> bool:
        with self._connect() as conn:
            return conn.execute(
                """UPDATE users SET plan_tier=?, subscription_open=?, billing_revision=billing_revision+1
                   WHERE stripe_customer_id=? AND billing_revision=? AND stripe_customer_id!=''""",
                (tier, int(opened), customer, revision),
            ).rowcount == 1

    def update_user_plan(self, user_id: str, plan_tier: str) -> dict[str, str] | None:
        """Update a user's active subscription tier."""
        with self._connect() as conn:
            conn.execute("UPDATE users SET plan_tier = ? WHERE id = ?", (plan_tier, user_id))
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None

    def update_user_password(self, user_id: str, password_hash: str) -> dict[str, str] | None:
        """Update a user's stored password hash and bump token_version to revoke older tokens."""
        with self._connect() as conn:
            conn.execute(
                "UPDATE users SET password_hash = ?, token_version = COALESCE(token_version, 1) + 1 WHERE id = ?",
                (password_hash, user_id),
            )
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None

    def get_monthly_usage(self, user_id: str) -> int:
        """Return number of scans used in the current UTC month."""
        period_ym = datetime.now(UTC).strftime("%Y-%m")
        with self._connect() as conn:
            row = conn.execute(
                "SELECT scans_used FROM usage_ledger WHERE user_id = ? AND period_ym = ?",
                (user_id, period_ym),
            ).fetchone()
        return int(row["scans_used"]) if row else 0

    def get_monthly_probes(self, user_id: str) -> int:
        """Return number of AI prompt probes used in the current UTC month."""
        period_ym = datetime.now(UTC).strftime("%Y-%m")
        with self._connect() as conn:
            row = conn.execute(
                "SELECT probes_used FROM usage_ledger WHERE user_id = ? AND period_ym = ?",
                (user_id, period_ym),
            ).fetchone()
        return int(row["probes_used"]) if row else 0

    def increment_usage(self, user_id: str, probes: int = 0) -> int:
        """Increment monthly scan and probe counters for a user."""
        period_ym = datetime.now(UTC).strftime("%Y-%m")
        now = datetime.now(UTC).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO usage_ledger (user_id, period_ym, scans_used, probes_used, updated_at)
                VALUES (?, ?, 1, ?, ?)
                ON CONFLICT(user_id, period_ym) DO UPDATE SET
                    scans_used = scans_used + 1,
                    probes_used = probes_used + excluded.probes_used,
                    updated_at = excluded.updated_at
                """,
                (user_id, period_ym, max(0, probes), now),
            )
            row = conn.execute(
                "SELECT scans_used FROM usage_ledger WHERE user_id = ? AND period_ym = ?",
                (user_id, period_ym),
            ).fetchone()
        return int(row["scans_used"]) if row else 1

    def create_schedule(
        self,
        schedule_id: str,
        user_id: str,
        url: str,
        brand_name: str,
        cadence: str = "weekly",
        monitor_crawl: bool = False,
    ) -> dict[str, str]:
        """Persist a recurring scan schedule for a brand."""
        now = datetime.now(UTC)
        delta = timedelta(days=1 if cadence == "daily" else 7)
        next_run = (now + delta).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO scheduled_scans (id, user_id, url, brand_name, cadence, next_run_at, created_at, monitor_crawl)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (schedule_id, user_id, url, brand_name, cadence, next_run, now.isoformat(), "yes" if monitor_crawl else ""),
            )
            row = conn.execute("SELECT * FROM scheduled_scans WHERE id = ?", (schedule_id,)).fetchone()
        return dict(row)

    def list_schedules(self, user_id: str = "") -> list[dict[str, str]]:
        """List recurring scan schedules owned by user_id."""
        if not user_id:
            return []
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM scheduled_scans WHERE user_id = ? ORDER BY created_at DESC",
                (user_id,),
            ).fetchall()
        return [dict(r) for r in rows]

    def set_digest(self, schedule_id: str, user_id: str, enabled: bool) -> bool:
        with self._connect() as conn:
            return conn.execute("UPDATE scheduled_scans SET digest=? WHERE id=? AND user_id=?",
                                ("weekly" if enabled else "", schedule_id, user_id)).rowcount == 1

    def record_digest(self, schedule_id: str, now: datetime, score: int) -> None:
        with self._connect() as conn:
            conn.execute("UPDATE scheduled_scans SET last_digest_at=?, last_digest_score=? WHERE id=?",
                         (now.isoformat(), str(score), schedule_id))

    def delete_schedule(self, schedule_id: str, user_id: str = "") -> bool:
        """Delete a recurring scan schedule owned by user_id."""
        if not user_id:
            return False
        with self._connect() as conn:
            cur = conn.execute(
                "DELETE FROM scheduled_scans WHERE id = ? AND user_id = ?",
                (schedule_id, user_id),
            )
        return cur.rowcount > 0

    def delete_orphaned_schedule(self, schedule_id: str) -> bool:
        """Delete an orphaned scheduled scan row whose owner no longer exists."""
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM scheduled_scans WHERE id = ?", (schedule_id,))
        return cur.rowcount > 0

    def list_due_schedules(self, now_iso: str) -> list[dict[str, str]]:
        """Return all schedules whose next_run_at <= now_iso."""
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM scheduled_scans WHERE next_run_at <= ? ORDER BY next_run_at ASC",
                (now_iso,),
            ).fetchall()
        return [dict(r) for r in rows]

    def mark_schedule_ran(self, schedule_id: str, cadence: str, now: datetime) -> None:
        """Advance next_run_at by 1 day (daily) or 7 days (weekly)."""
        delta = timedelta(days=1 if cadence == "daily" else 7)
        next_run = (now + delta).isoformat()
        with self._connect() as conn:
            conn.execute(
                "UPDATE scheduled_scans SET next_run_at = ? WHERE id = ?",
                (next_run, schedule_id),
            )

    def claim_schedule(self, schedule: dict[str,str], now: datetime) -> bool:
        """Compare and advance the due date in one write across scheduler workers."""
        due=(now+timedelta(days=1 if schedule["cadence"]=="daily" else 7)).isoformat()
        with self._connect() as db:
            return db.execute("""UPDATE scheduled_scans SET next_run_at=?,last_check=?,last_result='running'
                WHERE id=? AND user_id=? AND next_run_at=?""",
                (due,now.isoformat(),schedule["id"],schedule["user_id"],schedule["next_run_at"])).rowcount==1

    def schedule_result(self, sid: str, result: str) -> None:
        with self._connect() as db:
            db.execute("UPDATE scheduled_scans SET last_result=? WHERE id=?",(result,sid))
