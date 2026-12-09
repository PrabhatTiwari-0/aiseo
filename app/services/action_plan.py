"""Turn a scan's readiness gaps into an ordered action plan, and re-check fixes live."""

from __future__ import annotations

from dataclasses import dataclass, field
from urllib.parse import urlparse

from app.models import (
    ActionCategory,
    ActionItem,
    ActionPlan,
    ActionStatusRecord,
    ScanReport,
    ScoreComponent,
)
from app.models.actions import FixKey
from app.services.scoring import READINESS_WEIGHT, compute_overall_score

# Lower = quicker. Used to break ties between items worth the same points.
_EFFORT_RANK: dict[ActionCategory, int] = {
    "crawlers": 0,
    "llms_txt": 1,
    "schema": 2,
    "content": 3,
    "rendering": 4,
}

_SCHEMA_FIX_KEYS = {
    "Organization": "json_ld_organization",
    "Product/SoftwareApplication": "json_ld_product_or_app",
    "FAQPage": "json_ld_faq",
}


@dataclass(frozen=True)
class _Guide:
    title: str
    effort: str
    steps: list[str]
    fix_keys: list[FixKey] = field(default_factory=list)


def _origin(url: str) -> str:
    parsed = urlparse(url)
    return f"{parsed.scheme}://{parsed.netloc}" if parsed.netloc else url.rstrip("/")


def _guide(category: ActionCategory, report: ScanReport) -> _Guide:
    """Title, effort, concrete steps and relevant generated fixes for one area."""
    audit = report.technical_audit
    origin = _origin(report.url)

    if category == "crawlers":
        search_bots = [c for c in audit.crawler_statuses if c.purpose != "training"] or list(audit.crawler_statuses)
        blocked = [c for c in search_bots if c.status == "blocked"]
        path_blocked = [c for c in search_bots if c.status != "blocked" and c.blocked_paths]
        if blocked:
            names = ", ".join(c.bot_name for c in blocked)
            example = next((c.matched_rule for c in blocked if c.matched_rule), "")
            rule_step = (
                f"Remove the rules that block {names}"
                + (f" (for example `{example}`)." if example else ".")
            )
        elif path_blocked:
            names = ", ".join(c.bot_name for c in path_blocked)
            paths = ", ".join(dict.fromkeys(p for c in path_blocked for p in c.blocked_paths))
            rule_step = f"Allow {names} on {paths}."
        else:
            rule_step = "Verify search crawler rules on public pages."
        return _Guide(
            title="Let AI search bots into your site",
            effort="5 min",
            steps=[
                f"Open {origin}/robots.txt.",
                rule_step,
                "Add the search-bot allow block below and deploy.",
            ],
            fix_keys=["robots_txt_snippet"],
        )

    if category == "rendering":
        if audit.render_check.fetch_error:
            return _Guide(
                title="Make your page reachable",
                effort="30 min",
                steps=[
                    f"Make sure {report.url} returns HTTP 200 to automated clients.",
                    "If a firewall or bot protection blocks crawlers, allow AI search bots through.",
                ],
                fix_keys=[],
            )
        return _Guide(
            title="Put key content in the raw HTML",
            effort="1–3 days",
            steps=[
                "Server-render or pre-render your homepage, pricing and comparison pages.",
                "Make sure pricing, features and FAQs are in the HTML before any JavaScript runs.",
                "Check with “View source”: the copy should be visible there, not just on screen.",
            ],
            fix_keys=[],
        )

    if category == "schema":
        missing = audit.schema_check.missing_recommended
        keys = [_SCHEMA_FIX_KEYS[m] for m in missing if m in _SCHEMA_FIX_KEYS] or list(
            _SCHEMA_FIX_KEYS.values()
        )
        return _Guide(
            title="Add structured data (JSON-LD)",
            effort="15 min",
            steps=[
                "Paste the JSON-LD blocks below inside the <head> of your homepage.",
                *([f"Currently missing: {', '.join(missing)}."] if missing else []),
                "Validate the page with Google’s Rich Results Test.",
            ],
            fix_keys=keys,
        )

    if category == "llms_txt":
        return _Guide(
            title="Publish an /llms.txt file",
            effort="10 min",
            steps=[
                f"Save the file below so it loads at {origin}/llms.txt.",
                "Serve it as plain text, not as an HTML page.",
                "Keep its Markdown links pointing at your most important pages.",
            ],
            fix_keys=["llms_txt"],
        )

    return _Guide(
        title="Rewrite headings as buyer questions",
        effort="1–2 hours",
        steps=[
            "Turn vague H2 headings into the questions buyers ask (suggestions below).",
            "Put a direct 40–60 word answer right under each question.",
            "Add a comparison table or list, and state pricing plainly.",
        ],
        fix_keys=["answer_first_rewrites"],
    )


def _has_fix(report: ScanReport, key: FixKey) -> bool:
    """Whether a generated fix (or a note about it) exists to show for this key."""
    fixes = report.fixes
    if fixes.notes.get(key):
        return True
    if key == "answer_first_rewrites":
        return bool(fixes.answer_first_rewrites)
    return bool(getattr(fixes, key).strip())


def build_action_plan(
    report: ScanReport,
    statuses: dict[str, ActionStatusRecord],
    can_verify: bool,
) -> ActionPlan:
    """Every readiness area that lost points becomes an action, biggest gain first."""
    breakdown = report.technical_audit.score_breakdown
    items: list[ActionItem] = []

    for comp in breakdown:
        lost = comp.max_points - comp.earned
        if lost <= 0:
            continue
        record = statuses.get(comp.category)
        guide = _guide(comp.category, report)
        fix_keys = [key for key in guide.fix_keys if _has_fix(report, key)]
        verified = record.verified if record else None
        if verified and verified.earned >= verified.max_points:
            status = "verified"
        elif verified and verified.earned > comp.earned:
            status = "improved"
        elif record and record.done:
            status = "done"
        else:
            status = "todo"
        items.append(
            ActionItem(
                category=comp.category,
                title=guide.title,
                why=comp.summary,
                steps=guide.steps,
                effort=guide.effort,
                readiness_points=lost,
                overall_points=round(lost * READINESS_WEIGHT),
                fix_keys=fix_keys,
                earned_at_scan=comp.earned,
                max_points=comp.max_points,
                done=bool(record and record.done),
                verified=verified,
                verified_at=record.verified_at if record else None,
                status=status,
            )
        )

    items.sort(key=lambda i: (-i.readiness_points, _EFFORT_RANK[i.category]))

    def live_or_scan(comp: ScoreComponent) -> int:
        record = statuses.get(comp.category)
        return record.verified.earned if record and record.verified else comp.earned

    verified_readiness = sum(live_or_scan(c) for c in breakdown)
    return ActionPlan(
        scan_id=report.id,
        can_verify=can_verify,
        readiness_score=report.technical_audit.readiness_score,
        verified_readiness_score=verified_readiness,
        estimated_overall_score=compute_overall_score(
            verified_readiness, report.visibility.visibility_score
        ),
        overall_score=report.overall_score,
        items=items,
    )
