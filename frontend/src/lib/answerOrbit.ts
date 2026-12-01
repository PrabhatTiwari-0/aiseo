/**
 * Answer Orbit: a polar layout where every visual channel encodes data.
 *
 *  - Slice (angle)      → buyer question
 *  - Line from centre   → one AI answer (question × engine)
 *  - Distance to centre → rank in that answer (#1 innermost; outer red ring = not mentioned)
 *  - Height             → AI engine (one level per engine)
 *  - Outer diamonds     → websites the answers cited, sized by citation count
 *
 * Pure functions only, so the scene, the "How to read this" panel, the legend and the
 * guided tour all describe exactly the same numbers.
 */
import type { EngineName, PromptProbeResult } from "@/types/aiseo";

export type Vec3 = [number, number, number];

export const RANK_RADII = [4, 7, 10, 13] as const; // #1, #2, #3, #4+
export const INNER_RADIUS = 2.2;
export const ABSENT_RADIUS = 16.5;
export const DOMAIN_RADIUS = 22.5;
export const LAYER_GAP = 3.6;

const ENGINE_ORDER: EngineName[] = ["gemini", "perplexity", "openai", "demo"];
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Polar → world. θ = π/2 is "up" on screen when viewed from the default camera. */
export function polar(radius: number, angle: number, y: number): Vec3 {
  return [radius * Math.cos(angle), y, -radius * Math.sin(angle)];
}

export function rankRadius(rank: number): number {
  return RANK_RADII[Math.min(rank, 4) - 1];
}

export interface OrbitQuestion {
  index: number;
  prompt: string;
  angle: number;
}

export interface OrbitEngine {
  engine: EngineName;
  y: number;
}

export interface OrbitMarker {
  key: string;
  brand: string;
  isTarget: boolean;
  rank: number | null; // null = target brand not mentioned
  position: Vec3;
}

export interface OrbitAnswer {
  /** Index into report.visibility.prompt_results (matches graph node ids). */
  probeIndex: number;
  nodeId: string;
  engine: EngineName;
  question: OrbitQuestion;
  angle: number;
  y: number;
  /** Whether this answer mentioned the target brand at all. */
  mentioned: boolean;
  targetRank: number | null;
  winner: string | null;
  markers: OrbitMarker[];
  spokeStart: Vec3;
  spokeEnd: Vec3;
}

export interface OrbitDomain {
  domain: string;
  nodeId: string;
  count: number;
  position: Vec3;
  /** probe indexes that cited this domain */
  citedBy: number[];
  /** "lost" = only cited where you were missing, "won" = only where you appeared. */
  tone: "lost" | "won" | "mixed";
}

export interface OrbitInsights {
  brandName: string;
  answers: number;
  mentioned: number;
  rankedFirst: number;
  missing: number;
  engines: number;
  lost: { prompt: string; engine: EngineName; winner: string | null; probeIndex: number } | null;
  topDomain: { domain: string; count: number; lostCitations: number } | null;
  domainCount: number;
}

export interface OrbitModel {
  questions: OrbitQuestion[];
  engines: OrbitEngine[];
  answers: OrbitAnswer[];
  domains: OrbitDomain[];
  insights: OrbitInsights;
  sliceWidth: number;
  /** Angle of the gap between the last and first slice, used for axis labels. */
  axisAngle: number;
  radius: number;
  topY: number;
}

function circularMean(angles: number[]): number {
  const x = angles.reduce((s, a) => s + Math.cos(a), 0);
  const y = angles.reduce((s, a) => s + Math.sin(a), 0);
  return Math.atan2(y, x);
}

/** The only parts of a scan the orbit needs; a full ScanReport satisfies it. */
export type OrbitProbe = Pick<
  PromptProbeResult,
  "prompt" | "engine" | "error" | "mentioned_brands" | "brand_rank" | "brand_mentioned" | "cited_sources"
>;
export interface OrbitSource {
  brand_name: string;
  visibility: { prompt_results: OrbitProbe[] };
}

export function buildOrbitModel(report: OrbitSource): OrbitModel {
  const probes = report.visibility.prompt_results;
  const brandName = report.brand_name;

  const prompts: string[] = [];
  for (const p of probes) if (!prompts.includes(p.prompt)) prompts.push(p.prompt);
  const sliceWidth = (Math.PI * 2) / Math.max(prompts.length, 1);
  const questions: OrbitQuestion[] = prompts.map((prompt, index) => ({
    index,
    prompt,
    angle: Math.PI / 2 - index * sliceWidth, // first question at the top, then clockwise
  }));

  const engineNames = ENGINE_ORDER.filter((e) => probes.some((p) => p.engine === e));
  const engines: OrbitEngine[] = engineNames.map((engine, i) => ({
    engine,
    y: ((engineNames.length - 1) / 2 - i) * LAYER_GAP,
  }));
  const engineIndex = new Map(engineNames.map((e, i) => [e, i]));
  const engineY = new Map(engines.map((e) => [e.engine, e.y]));

  const answers: OrbitAnswer[] = [];
  probes.forEach((probe: OrbitProbe, probeIndex) => {
    if (probe.error) return;
    const question = questions.find((q) => q.prompt === probe.prompt)!;
    const e = engineIndex.get(probe.engine) ?? 0;
    const E = engineNames.length;
    // With several engines, each gets its own line inside the slice so they stay apart in top view.
    const angle = question.angle + (E > 1 ? ((E - 1) / 2 - e) * (sliceWidth / E) * 0.7 : 0);
    const y = engineY.get(probe.engine) ?? 0;

    const markers: OrbitMarker[] = probe.mentioned_brands.map((brand, i) => {
      const isTarget = same(brand, brandName);
      const rank = isTarget && probe.brand_rank ? probe.brand_rank : i + 1;
      const extra = rank > 4 ? (rank - 4) * 0.09 : 0; // fan out #5+ along the #4+ ring
      return {
        key: `${probeIndex}:${brand}`,
        brand,
        isTarget,
        rank,
        position: polar(rankRadius(rank), angle + extra, y),
      };
    });
    if (!probe.brand_mentioned) {
      markers.push({
        key: `${probeIndex}:absent`,
        brand: brandName,
        isTarget: true,
        rank: null,
        position: polar(ABSENT_RADIUS, angle, y),
      });
    }

    answers.push({
      probeIndex,
      nodeId: `prompt:${probe.engine}:${probeIndex}`,
      engine: probe.engine,
      question,
      angle,
      y,
      mentioned: probe.brand_mentioned,
      targetRank: probe.brand_mentioned ? (probe.brand_rank ?? null) : null,
      winner: probe.mentioned_brands[0] ?? null,
      markers,
      spokeStart: polar(INNER_RADIUS, angle, y),
      spokeEnd: polar(ABSENT_RADIUS, angle, y),
    });
  });

  // Websites cited, placed outside the slices that cited them.
  const byDomain = new Map<string, number[]>();
  probes.forEach((probe, probeIndex) => {
    if (probe.error) return;
    for (const src of probe.cited_sources) {
      const list = byDomain.get(src.domain) ?? [];
      if (!list.includes(probeIndex)) list.push(probeIndex);
      byDomain.set(src.domain, list);
    }
  });
  const answerByProbe = new Map(answers.map((a) => [a.probeIndex, a]));
  const placed: Array<{ angle: number }> = [];
  const domains: OrbitDomain[] = [...byDomain.entries()]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([domain, citedBy]) => {
      const citing = citedBy.map((i) => answerByProbe.get(i)).filter(Boolean) as OrbitAnswer[];
      let angle = circularMean(citing.map((a) => a.angle));
      // Nudge apart domains that would sit on top of each other.
      const crowd = placed.filter((p) => Math.abs(Math.atan2(Math.sin(p.angle - angle), Math.cos(p.angle - angle))) < 0.2).length;
      angle += crowd * 0.22 * (crowd % 2 ? 1 : -1);
      placed.push({ angle });
      const y = citing.reduce((s, a) => s + a.y, 0) / Math.max(citing.length, 1);
      const lostCount = citing.filter((a) => !a.mentioned).length;
      const tone: OrbitDomain["tone"] =
        lostCount === citing.length ? "lost" : lostCount === 0 ? "won" : "mixed";
      return {
        domain,
        nodeId: `domain:${domain}`,
        count: citedBy.length,
        position: polar(DOMAIN_RADIUS + (crowd ? 1.2 : 0), angle, y),
        citedBy,
        tone,
      };
    });

  // Plain-language facts used by the panel, legend and tour.
  const mentioned = answers.filter((a) => a.mentioned).length;
  // Prefer a lost answer where a competitor took #1: that's the clearest story to show.
  const lostAnswer =
    answers.find((a) => !a.mentioned && a.winner) ?? answers.find((a) => !a.mentioned);
  const top = domains[0];
  const insights: OrbitInsights = {
    brandName,
    answers: answers.length,
    mentioned,
    rankedFirst: answers.filter((a) => a.markers.some((m) => m.isTarget && m.rank === 1)).length,
    missing: answers.length - mentioned,
    engines: engines.length,
    lost: lostAnswer
      ? {
          prompt: lostAnswer.question.prompt,
          engine: lostAnswer.engine,
          winner: lostAnswer.winner,
          probeIndex: lostAnswer.probeIndex,
        }
      : null,
    topDomain: top
      ? {
          domain: top.domain,
          count: top.count,
          lostCitations: top.citedBy.filter((i) => answerByProbe.get(i)?.mentioned === false).length,
        }
      : null,
    domainCount: domains.length,
  };

  return {
    questions,
    engines,
    answers,
    domains,
    insights,
    sliceWidth,
    axisAngle: Math.PI / 2 + sliceWidth / 2,
    radius: DOMAIN_RADIUS + 2,
    topY: engines.length ? engines[0].y : 0,
  };
}

export const ENGINE_NAMES: Record<EngineName, string> = {
  gemini: "Gemini",
  perplexity: "Perplexity",
  openai: "OpenAI Search",
  demo: "Demo engine",
};

export interface TourStep {
  title: string;
  body: string;
  /** Camera framing: a view name, or a point to focus on. */
  view: "iso" | "top" | { focus: Vec3; distance: number };
  /** What the step is talking about; the scene dims everything else and labels it. */
  highlight?: { kind: "answer"; probeIndex: number } | { kind: "domain"; domain: string };
}

/** Guided tour narrated with this scan's real numbers; steps without data are skipped. */
export function buildTourSteps(model: OrbitModel): TourStep[] {
  const { insights: ins } = model;
  const steps: TourStep[] = [
    {
      title: "Every AI answer from this scan",
      body: `Each line from the centre is one answer to a buyer question. The dots on it are the brands that answer recommended. ${ins.brandName} is the green dot.`,
      view: "iso",
    },
    {
      title: "Closer to the centre = ranked higher",
      body: `Rings mark #1, #2, #3 and #4+. A red ring on the outer edge means ${ins.brandName} wasn't mentioned at all. ${ins.brandName} is #1 in ${ins.rankedFirst} of ${ins.answers} answers.`,
      view: "top",
    },
  ];
  if (ins.lost) {
    const answer = model.answers.find((a) => a.probeIndex === ins.lost!.probeIndex)!;
    steps.push({
      title: "Where you're missing",
      body: `For “${ins.lost.prompt}”, ${ENGINE_NAMES[ins.lost.engine]} didn't mention ${ins.brandName}${
        ins.lost.winner ? `; ${ins.lost.winner} is ranked #1` : ""
      }.`,
      view: { focus: polar(9, answer.angle, answer.y), distance: 34 },
      highlight: { kind: "answer", probeIndex: answer.probeIndex },
    });
  }
  if (ins.topDomain) {
    const dom = model.domains[0];
    steps.push({
      title: "Where AI got its answers",
      body: `${ins.topDomain.domain} was quoted in ${ins.topDomain.count} answer${ins.topDomain.count === 1 ? "" : "s"}${
        ins.topDomain.lostCitations
          ? `, including ${ins.topDomain.lostCitations} that ${ins.brandName} is missing from`
          : ""
      }. Getting listed there is the quickest off-site fix.`,
      view: { focus: polar(14, Math.atan2(-dom.position[2], dom.position[0]), dom.position[1]), distance: 40 },
      highlight: { kind: "domain", domain: dom.domain },
    });
  }
  steps.push({
    title: "Explore it yourself",
    body: "Hover a dot for a one-line summary, or click it to read the full answer on the right. Drag to rotate; the buttons at the bottom reset the view.",
    view: "iso",
  });
  return steps;
}
