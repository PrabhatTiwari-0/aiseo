import { DEFAULT_REGIONS, mapQuickAuditToRegions } from "@/components/marketing/XRayHero";
import type { Finding } from "@/components/three/NightMarketScene";
import type { QuickAuditResponse } from "@/types/aiseo";

/**
 * One source for "what did the free check find": the verdict card, the hero stall and the
 * sign-up stall all read from here, so they always name the same things.
 */

const ISSUE_CODE_LABELS: Record<string, string> = {
  crawlers: "AI bots blocked",
  rendering: "Content needs JavaScript",
  schema: "No structured data",
  llms_txt: "No /llms.txt guide",
  content: "Hard for AI to quote",
};

/** Labels for issues where the site has something, just not enough (e.g. some JSON-LD, not all). */
const PARTIAL_LABELS: Record<string, string> = {
  schema: "Structured data incomplete",
  llms_txt: "/llms.txt incomplete",
  content: "Could be easier to quote",
};

function shortIssueLabel(
  label: string,
  code?: string,
  partial = false,
): string {
  if (code && partial && PARTIAL_LABELS[code]) return PARTIAL_LABELS[code];
  if (code && ISSUE_CODE_LABELS[code]) return ISSUE_CODE_LABELS[code];
  const l = label.toLowerCase();
  if (l.includes("llms.txt")) return "No /llms.txt guide";
  if (l.includes("robots") || l.includes("blocked")) return "AI bots blocked";
  if (l.includes("json-ld") || l.includes("schema")) return "No structured data";
  if (/\bjavascript\b|\bjs\b|raw html|js-rendering/.test(l)) return "Content needs JavaScript";
  if (l.includes("answer-first") || l.includes("q&a")) return "Hard for AI to quote";
  return label.split(" ").slice(0, 4).join(" ");
}

/** True when the site has part of this area (so "No …" would be wrong). */
function isPartial(code: string | undefined, result: QuickAuditResponse): boolean {
  if (code === "schema") return result.jsonld_types.length > 0;
  if (code === "llms_txt") return result.has_llms_txt;
  if (code === "content") {
    const area = result.score_breakdown.find((c) => c.category === "content");
    return !!area && area.earned > 0;
  }
  return false;
}

const AREA_LABEL: Record<string, Record<"good" | "warn" | "bad", string>> = {
  crawlers: { good: "AI search bots allowed in", warn: "Some AI bots blocked", bad: "AI search bots blocked" },
  rendering: { good: "Readable without JavaScript", warn: "Some content needs JavaScript", bad: "Content needs JavaScript" },
  schema: { good: "Structured data complete", warn: "Structured data incomplete", bad: "No structured data" },
  llms_txt: { good: "/llms.txt guide present", warn: "/llms.txt incomplete", bad: "No /llms.txt guide" },
  content: { good: "Easy for AI to quote", warn: "Could be easier to quote", bad: "Hard for AI to quote" },
};
const AREA_ORDER = ["crawlers", "rendering", "schema", "llms_txt", "content"];

export type VerdictFix = { key: string; label: string; severity: "bad" | "warn"; points_lost: number };

/**
 * Every area that lost points, biggest loss first. Built from the same score breakdown as the
 * stall's rows, so the card and the 3D scene always name the same things and the points add up.
 */
export function fixesFromResult(result: QuickAuditResponse): VerdictFix[] {
  const parts = result.score_breakdown ?? [];
  if (parts.length === 0) {
    return result.top_issues
      .filter((i) => i.points_lost > 0)
      .slice(0, 3)
      .map((i) => ({
        key: i.code ?? i.label,
        label: shortIssueLabel(i.label, i.code, isPartial(i.code, result)),
        severity: i.severity,
        points_lost: i.points_lost,
      }));
  }
  return parts
    .filter((c) => c.max_points - c.earned > 0 && AREA_LABEL[c.category])
    .sort((a, b) => b.max_points - b.earned - (a.max_points - a.earned))
    .map((c) => {
      const severity = c.earned <= 0 ? "bad" : "warn";
      return { key: c.category, label: AREA_LABEL[c.category][severity], severity, points_lost: Math.round(c.max_points - c.earned) };
    });
}

/** The stall's five rows from the real score breakdown, so they always agree with the verdict card. */
export function findingsFromResult(result: QuickAuditResponse): Finding[] {
  const parts = result.score_breakdown ?? [];
  if (parts.length === 0) {
    return mapQuickAuditToRegions(result)
      .slice(0, 5)
      .map((r) => ({ tone: r.crawler.tone, label: r.crawler.label }));
  }
  return AREA_ORDER.flatMap((cat) => {
    const c = parts.find((p) => p.category === cat);
    if (!c) return [];
    const tone: Finding["tone"] = c.earned >= c.max_points ? "good" : c.earned <= 0 ? "bad" : "warn";
    let label = AREA_LABEL[cat][tone];
    if (cat === "schema" && result.jsonld_types.length > 0) label += ` (found: ${result.jsonld_types.slice(0, 2).join(", ")})`;
    return [{ tone, label }];
  });
}

/** The worked example shown before anyone runs a check. */
export function exampleFindings(): Finding[] {
  return DEFAULT_REGIONS.slice(0, 5).map((r) => ({ tone: r.crawler.tone, label: r.crawler.label }));
}
