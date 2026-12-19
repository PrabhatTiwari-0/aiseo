import type { ReactNode } from "react";

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Strip demo prefixes and Markdown so an AI reply reads as plain quoted text. */
export function cleanAnswerText(raw: string): string {
  return raw
    .replace(/^\s*\[(?:GEMINI|PERPLEXITY|OPENAI)?\s*DEMO\]\s*/i, "")
    .replace(/\*\*|__/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** First `maxWords` words of a reply, and whether anything was cut. */
export function excerptWords(text: string, maxWords = 70): { text: string; truncated: boolean } {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return { text: words.join(" "), truncated: false };
  return { text: words.slice(0, maxWords).join(" "), truncated: true };
}

/** Unique competitor names for one answer, never including the brand itself. */
export function competitorNamesFor(
  brandName: string,
  lists: string[][],
): string[] {
  const unique: string[] = [];
  for (const name of lists.flat()) {
    if (name.trim().length > 1 && !sameName(name, brandName) && !unique.some((u) => sameName(u, name))) {
      unique.push(name);
    }
  }
  return unique;
}

/** Your brand highlighted green, competitors in bold. */
export function highlightReply(text: string, brandName: string, competitors: string[]): ReactNode[] {
  const names = [brandName, ...competitors].filter((n) => n.trim().length > 1);
  if (!names.length) return [text];

  const pattern = new RegExp(
    `(?<![\\w])(${names
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp)
      .join("|")})(?![\\w])(?!\\s+(?:CRM|Starter|Plus|Pro|Free|Enterprise|Cloud|Suite|Analytics)\\b)`,
    "gi",
  );

  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push(text.slice(last, start));
    const isTarget = sameName(match[0], brandName);
    nodes.push(
      isTarget ? (
        <mark
          key={`${start}-${match[0]}`}
          className="rounded-[3px] bg-success-subtle px-0.5 font-medium text-success-ink [box-decoration-break:clone]"
        >
          {match[0]}
        </mark>
      ) : (
        <strong key={`${start}-${match[0]}`} className="font-semibold text-ink">
          {match[0]}
        </strong>
      ),
    );
    last = start + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

type RepeatInfo = { runs?: number; mentioned_runs?: number | null; error?: string | null };

/**
 * "Mentioned in" totals. When questions were asked several times, every answer counts
 * (e.g. 6 of 12 answers); otherwise it's questions mentioned out of questions asked.
 */
export function mentionTotals(probes: (RepeatInfo & { brand_mentioned: boolean })[]): {
  hits: number;
  total: number;
  label: string;
} {
  const ok = probes.filter((p) => !p.error);
  const repeated = ok.some((p) => (p.runs ?? 1) > 1 && p.mentioned_runs != null);
  if (!repeated) {
    const hits = probes.filter((p) => p.brand_mentioned).length;
    return { hits, total: probes.length, label: `${hits} of ${probes.length}` };
  }
  let hits = 0;
  let total = 0;
  for (const p of ok) {
    const runs = p.runs ?? 1;
    total += runs;
    hits += runs > 1 && p.mentioned_runs != null ? p.mentioned_runs : p.brand_mentioned ? 1 : 0;
  }
  return { hits, total, label: `${hits} of ${total} answers` };
}

/** "2 of 3" when a question was asked more than once, else null. */
export function repeatCount(probe: RepeatInfo): { mentioned: number; runs: number } | null {
  const runs = probe.runs ?? 1;
  if (probe.error || runs <= 1 || probe.mentioned_runs == null) return null;
  return { mentioned: Math.min(probe.mentioned_runs, runs), runs };
}

/** Muted "2 of 3 answers" note shown next to a mentioned / not-mentioned pill. */
export function RepeatCount({ probe, compact = false }: { probe: RepeatInfo; compact?: boolean }) {
  const rc = repeatCount(probe);
  if (!rc) return null;
  return (
    <span
      className="whitespace-nowrap text-caption tabular-nums text-muted"
      title={`We asked this question ${rc.runs} times because AI answers vary. Your brand came up in ${rc.mentioned}.`}
    >
      {compact ? `${rc.mentioned}/${rc.runs}` : `${rc.mentioned} of ${rc.runs} answers`}
    </span>
  );
}

export const SENTIMENT_LABEL: Record<string, { label: string; tone: "success" | "neutral" | "error" }> = {
  positive: { label: "Positive about you", tone: "success" },
  neutral: { label: "Neutral about you", tone: "neutral" },
  negative: { label: "Negative about you", tone: "error" },
};
