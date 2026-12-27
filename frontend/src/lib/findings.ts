import type { QuickAuditResponse } from "@/types/aiseo";

// Shared wording for the homepage and the saved check on signup.
const ISSUE_CODE_LABELS: Record<string, string> = {
  crawlers: "AI bots blocked",
  rendering: "Check the page HTML",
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
  if (/\bjavascript\b|\bjs\b|raw html|js-rendering/.test(l)) return "Check the page HTML";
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

const AREA_LABEL: Record<string, Record<"warn" | "bad", string>> = {
  crawlers: { warn: "Review blocked crawlers", bad: "Check AI crawler permissions" },
  rendering: { warn: "Check the page HTML", bad: "Check the page HTML" },
  schema: { warn: "Complete the structured data", bad: "Add structured data" },
  llms_txt: { warn: "Complete the /llms.txt guide", bad: "Publish an /llms.txt guide" },
  content: { warn: "Clarify headings and answers", bad: "Write direct answers to buyer questions" },
};

export type VerdictFix = { key: string; label: string; severity: "bad" | "warn"; points_lost: number };

/** Show the largest deductions first, using the same breakdown as the audit. */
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
