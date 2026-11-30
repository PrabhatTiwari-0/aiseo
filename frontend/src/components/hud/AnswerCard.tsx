"use client";

import {
  AlertTriangle,
  ChevronDown,
  ExternalLink,
  Search,
  UserRound,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/Badge";
import type { EngineName, PromptProbeResult } from "@/types/aiseo";

export const ENGINE_LABELS: Record<EngineName, string> = {
  gemini: "Gemini",
  perplexity: "Perplexity",
  openai: "OpenAI Search",
  demo: "Demo engine",
};

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Strip the markdown noise LLM answers carry so the text reads cleanly as prose. */
function tidyAnswer(raw: string) {
  return raw
    .replace(/\*\*|__/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Split answer text into plain runs and highlighted brand mentions.
 * The target brand is marked as a win; every other brand as a competitor.
 */
function highlightBrands(text: string, brandName: string, competitors: string[]): ReactNode[] {
  const names = [brandName, ...competitors].filter((n) => n.trim().length > 1);
  if (!names.length) return [text];

  const pattern = new RegExp(
    `(?<![\\w])(${names
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp)
      .join("|")})(?![\\w])`,
    "gi",
  );

  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push(text.slice(last, start));
    const isTarget = sameName(match[0], brandName);
    nodes.push(
      <mark
        key={`${start}-${match[0]}`}
        className={
          isTarget
            ? "rounded-[3px] bg-success/15 px-0.5 font-semibold text-success"
            : "rounded-[3px] bg-warning/10 px-0.5 font-medium text-ink"
        }
      >
        {match[0]}
      </mark>,
    );
    last = start + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function RankBadge({ probe }: { probe: PromptProbeResult }) {
  if (probe.error) return <Badge tone="warning" mono>Failed</Badge>;
  if (!probe.brand_mentioned) return <Badge tone="error" mono>Not mentioned</Badge>;
  return (
    <Badge tone="success" mono>
      {probe.brand_rank ? `Ranked #${probe.brand_rank}` : "Mentioned"}
    </Badge>
  );
}

export function AnswerCard({
  probe,
  brandName,
  extraCompetitors = [],
  defaultExpanded = false,
  className = "",
}: {
  probe: PromptProbeResult;
  brandName: string;
  /** Competitor names the user entered, in case the parser missed them in this answer. */
  extraCompetitors?: string[];
  defaultExpanded?: boolean;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const competitorNames = useMemo(() => {
    const all = [...probe.mentioned_brands, ...probe.competitors_mentioned, ...extraCompetitors];
    const unique: string[] = [];
    for (const name of all) {
      if (!sameName(name, brandName) && !unique.some((u) => sameName(u, name))) unique.push(name);
    }
    return unique;
  }, [brandName, extraCompetitors, probe.competitors_mentioned, probe.mentioned_brands]);

  const answer = useMemo(() => tidyAnswer(probe.raw_answer || ""), [probe.raw_answer]);
  const highlighted = useMemo(
    () => highlightBrands(answer, brandName, competitorNames),
    [answer, brandName, competitorNames],
  );
  const isLong = answer.length > 420;
  const isSimulated = probe.mode === "demo";

  return (
    <article
      className={`overflow-hidden rounded-[12px] border border-line bg-surface shadow-quiet ${className}`}
    >
      {/* Buyer question */}
      <header className="flex items-start justify-between gap-3 border-b border-line bg-subtle/60 px-4 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line bg-surface">
            <UserRound className="h-3.5 w-3.5 text-muted" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="text-[11px] text-muted">
              {isSimulated
                ? `Simulated ${ENGINE_LABELS[probe.engine]} answer to a buyer question`
                : `A buyer asked ${ENGINE_LABELS[probe.engine]}`}
            </div>
            <h3 className="text-[14px] font-semibold leading-snug text-ink">{probe.prompt}</h3>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <RankBadge probe={probe} />
          {isSimulated && <Badge tone="warning">Simulated</Badge>}
          {probe.cached && <Badge tone="neutral">Cached</Badge>}
        </div>
      </header>

      <div className="space-y-3.5 px-4 py-3.5">
        {/* Who got recommended, in answer order */}
        {(probe.mentioned_brands.length > 0 || !probe.brand_mentioned) && !probe.error && (
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-muted">Recommended in this answer</div>
            <ol className="flex flex-wrap gap-1.5">
              {probe.mentioned_brands.map((name, idx) => {
                const isTarget = sameName(name, brandName);
                return (
                  <li
                    key={`${name}-${idx}`}
                    className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[12px] ${
                      isTarget
                        ? "border-success/40 bg-success/10 font-semibold text-success"
                        : "border-line bg-canvas text-ink"
                    }`}
                  >
                    <span className="font-mono text-[10px] text-muted">#{idx + 1}</span>
                    {name}
                    {isTarget && <span className="text-[10px] font-medium">(you)</span>}
                  </li>
                );
              })}
              {!probe.brand_mentioned && (
                <li className="inline-flex items-center gap-1 rounded-[6px] border border-dashed border-error/40 px-2 py-0.5 text-[12px] text-error">
                  {brandName} — not mentioned
                </li>
              )}
            </ol>
          </div>
        )}

        {/* The answer itself */}
        {probe.error ? (
          <div className="rounded-[8px] border border-warning/30 bg-warning/10 p-2.5 text-[12px] text-ink">
            This engine call failed: {probe.error}
          </div>
        ) : answer ? (
          <div>
            <div className="mb-1 text-[11px] font-medium text-muted">What the AI answered</div>
            <div className="relative">
              <p
                className={`whitespace-pre-wrap text-[13px] leading-relaxed text-ink-2 ${
                  !expanded && isLong ? "line-clamp-5" : ""
                }`}
              >
                {highlighted}
              </p>
              {!expanded && isLong && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-surface to-transparent" />
              )}
            </div>
            {isLong && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
              >
                {expanded ? "Show less" : "Read full answer"}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
                />
              </button>
            )}
          </div>
        ) : null}

        {/* Accuracy / diagnosis note from the parser */}
        {probe.accuracy_notes && (
          <div className="flex gap-2 rounded-[8px] border border-warning/30 bg-warning/10 p-2.5 text-[12px] leading-relaxed text-ink">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
            <span>{probe.accuracy_notes}</span>
          </div>
        )}

        {/* Sources the AI cited */}
        {probe.cited_sources.length > 0 && (
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-muted">
              Sources it cited ({probe.cited_sources.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {probe.cited_sources.map((src, idx) => (
                <a
                  key={`${src.url}-${idx}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={src.title || src.url}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-[6px] border border-line bg-canvas px-2 py-1 text-[12px] text-ink transition-colors hover:border-accent"
                >
                  <span className="font-mono text-[10px] text-muted">{idx + 1}</span>
                  <span className="truncate">{src.domain}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-muted" aria-hidden />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* What it searched for before answering */}
        {probe.web_search_queries.length > 0 && (
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-muted">What it searched for</div>
            <div className="flex flex-wrap gap-1.5">
              {probe.web_search_queries.map((q) => (
                <span
                  key={q}
                  className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-0.5 text-[12px] text-ink-2"
                >
                  <Search className="h-3 w-3 text-muted" aria-hidden />
                  {q}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
