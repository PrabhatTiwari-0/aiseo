import { Bot, Braces, Code2, FileText, ListChecks, type LucideIcon } from "lucide-react";

import type {
  ActionCategory,
  ActionItem,
  EngineName,
  PlanTier,
  ScanReport,
  TechnicalAuditResult,
} from "@/types/aiseo";

export interface LayerMetaItem {
  category: ActionCategory;
  name: string;
  short: string;
  icon: LucideIcon;
  max: number;
  describe: string;
}

export const LAYER_META: Record<ActionCategory, LayerMetaItem> = {
  crawlers: {
    category: "crawlers",
    name: "AI crawlers allowed",
    short: "Crawlers",
    icon: Bot,
    max: 20,
    describe: "Whether robots.txt lets AI search bots read your site.",
  },
  rendering: {
    category: "rendering",
    name: "Readable without JavaScript",
    short: "Rendering",
    icon: Code2,
    max: 25,
    describe: "How much of your page exists in the raw HTML AI bots fetch.",
  },
  schema: {
    category: "schema",
    name: "Structured data",
    short: "Schema",
    icon: Braces,
    max: 20,
    describe: "JSON-LD that tells AI what your product, price and company are.",
  },
  llms_txt: {
    category: "llms_txt",
    name: "llms.txt guide",
    short: "llms.txt",
    icon: FileText,
    max: 5,
    describe: "An optional plain-text guide for AI agents and coding tools.",
  },
  content: {
    category: "content",
    name: "Answer-ready content",
    short: "Content",
    icon: ListChecks,
    max: 30,
    describe: "Question headings, comparisons, quotable facts and FAQs AI can quote.",
  },
};

export const LAYER_ORDER: ActionCategory[] = [
  "crawlers",
  "rendering",
  "schema",
  "llms_txt",
  "content",
];

export type LayerSeverityTone = "success" | "warning" | "error";

export function severity(earned: number, max: number): LayerSeverityTone {
  if (earned <= 0) return "error";
  if (earned < max) return "warning";
  return "success";
}

export function layerScore(audit: TechnicalAuditResult, category: ActionCategory): {
  earned: number;
  max: number;
  summary: string;
} {
  const meta = LAYER_META[category];
  const comp = audit.score_breakdown?.find((c) => c.category === category);
  if (comp) {
    return { earned: comp.earned, max: comp.max_points || meta.max, summary: comp.summary };
  }
  const hasCrit = audit.findings.some((f) => f.category === category && f.severity === "critical");
  const hasWarn = audit.findings.some((f) => f.category === category && f.severity === "warning");
  const earned = hasCrit ? 0 : hasWarn ? Math.round(meta.max / 2) : meta.max;
  return { earned, max: meta.max, summary: meta.describe };
}

/** Index in LAYER_ORDER of the layer losing the most points (falls back to 0). */
export function worstLayerIndex(audit: TechnicalAuditResult): number {
  let worstIdx = 0;
  let worstLost = -1;
  LAYER_ORDER.forEach((cat, idx) => {
    const sc = layerScore(audit, cat);
    const lost = Math.max(0, sc.max - sc.earned);
    if (lost > worstLost) {
      worstLost = lost;
      worstIdx = idx;
    }
  });
  return worstIdx;
}

export type EngineDisplayState = "connected" | "session" | "simulated" | "locked" | "off";

export function getEngineDisplayState(params: {
  engine: EngineName;
  planTier: PlanTier;
  serverConfigured: boolean;
  hasSessionKey?: boolean;
  usedDemo?: boolean;
}): { state: EngineDisplayState; label: string; requiredPlan?: "Starter" | "Growth" } {
  const { engine, planTier, serverConfigured, hasSessionKey = false, usedDemo = false } = params;
  if (engine === "perplexity" && planTier === "free") {
    return { state: "locked", label: "Locked · Starter", requiredPlan: "Starter" };
  }
  if (engine === "openai" && planTier !== "growth" && planTier !== "agency") {
    return { state: "locked", label: "Locked · Growth", requiredPlan: "Growth" };
  }
  if (serverConfigured) return { state: "connected", label: "Live" };
  if (hasSessionKey) return { state: "session", label: "Session key" };
  if (engine === "gemini" || usedDemo) return { state: "simulated", label: "Simulated" };
  return { state: "off", label: "Key needed" };
}

/** Single source of truth for fix gain shown on Overview, Action plan, and projections. */
export function actionGain(item: Pick<ActionItem, "readiness_points" | "overall_points">, visibilityMeasured: boolean): number {
  return visibilityMeasured ? item.overall_points : item.readiness_points;
}

export function sumPlannedGain(
  items: ActionItem[],
  plannedCategories: Iterable<ActionCategory>,
  visibilityMeasured: boolean,
): number {
  const plannedSet = new Set(plannedCategories);
  return items
    .filter((i) => plannedSet.has(i.category) && i.status !== "verified")
    .reduce((sum, i) => sum + actionGain(i, visibilityMeasured), 0);
}

export type VisibilityState = "measured" | "simulated" | "unconfigured";

export function visibilityState(report: ScanReport): VisibilityState {
  const prompts = report.visibility.prompt_results;
  if (prompts.length === 0) return "unconfigured";
  const allDemo =
    report.visibility.mode === "demo" || prompts.every((p) => p.mode === "demo");
  if (allDemo) return "simulated";
  if (report.visibility.visibility_score == null || !prompts.some(p => !p.error && p.mode !== "demo")) return "unconfigured";
  return "measured";
}
