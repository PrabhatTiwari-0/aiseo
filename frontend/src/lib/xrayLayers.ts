import type { Severity, TechnicalAuditResult } from "@/types/aiseo";

export interface XRayLayerInfo {
  index: number;
  category: TechnicalAuditResult["findings"][number]["category"];
  code: string;
  title: string;
  subtitle: string;
  severity: Severity;
}

export function buildXRayLayers(audit: TechnicalAuditResult): XRayLayerInfo[] {
  const findSeverity = (cat: XRayLayerInfo["category"]): Severity => {
    const matches = audit.findings.filter((f) => f.category === cat);
    if (matches.some((m) => m.severity === "critical")) return "critical";
    if (matches.some((m) => m.severity === "warning")) return "warning";
    return "pass";
  };

  const blockedCount = audit.crawler_statuses.filter(
    (c) => c.purpose !== "training" && c.status === "blocked",
  ).length;

  return [
    {
      index: 0,
      category: "crawlers",
      code: "01 // GATEKEEPER",
      title: "robots.txt AI Policies",
      subtitle: blockedCount
        ? `${blockedCount} AI search ${blockedCount === 1 ? "bot" : "bots"} blocked`
        : "All AI search bots permitted",
      severity: findSeverity("crawlers"),
    },
    {
      index: 1,
      category: "rendering",
      code: "02 // RENDERING",
      title: "Raw SSR HTML vs JS Shell",
      subtitle: audit.render_check.js_diff?.checked
        ? `${audit.render_check.js_diff.hidden_pct}% hidden in JS`
        : audit.render_check.ssr_extractable
          ? `${audit.answer_first.word_count} SSR words extractable`
          : "Low raw HTML / JS shell trap",
      severity: findSeverity("rendering"),
    },
    {
      index: 2,
      category: "schema",
      code: "03 // ENTITIES",
      title: "JSON-LD Knowledge Graph",
      subtitle: audit.schema_check.found_types.length
        ? audit.schema_check.found_types.join(", ")
        : "No structured schemas detected",
      severity: findSeverity("schema"),
    },
    {
      index: 3,
      category: "llms_txt",
      code: "04 // MANIFEST",
      title: "/llms.txt Index",
      subtitle: audit.llms_txt.exists ? `${audit.llms_txt.line_count} lines live` : "Missing /llms.txt",
      severity: findSeverity("llms_txt"),
    },
    {
      index: 4,
      category: "content",
      code: "05 // RAG BLOCKS",
      title: "Answer-First Copy & Tables",
      subtitle: `${Math.round(audit.answer_first.question_heading_ratio * 100)}% Q-headings · ${audit.answer_first.table_count} table(s)`,
      severity: findSeverity("content"),
    },
  ];
}
