"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";

import { EmptyState, EngineLogo, engineDisplayName } from "@/components/hud/ui";
import { visibilityState } from "@/lib/layers";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { PromptProbeResult, ScanReport } from "@/types/aiseo";

const MAX_BRAND_COLUMNS = 5;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function rankIn(probe: PromptProbeResult, brand: string, isTarget: boolean): number | null {
  if (isTarget) {
    if (!probe.brand_mentioned) return null;
    if (probe.brand_rank) return probe.brand_rank;
  }
  const idx = probe.mentioned_brands.findIndex((b) => same(b, brand));
  return idx >= 0 ? idx + 1 : null;
}

function excerptFor(rawAnswer: string, brand: string): string {
  const cleaned = rawAnswer.replace(/^\s*\[(?:GEMINI|PERPLEXITY|OPENAI)?\s*DEMO\]\s*/i, "");
  const sentences = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
  const hit = sentences.find((s) => s.toLowerCase().includes(brand.trim().toLowerCase()));
  return (hit ?? sentences[0] ?? "").slice(0, 140);
}

export function PromptBrandGrid({ report }: { report: ScanReport }) {
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setRenderDimension = useAiseoStore((s) => s.setRenderDimension);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);
  const [hoveredCell, setHoveredCell] = useState<{
    key: string;
    brand: string;
    rank: number;
    excerpt: string;
  } | null>(null);

  const measured = visibilityState(report) === "measured";
  const probes = report.visibility.prompt_results;

  if (!measured) {
    return (
      <section aria-labelledby="grid-heading" className="space-y-3">
        <h2 id="grid-heading" className="text-title-sm text-ink">
          Who AI recommends
        </h2>
        <EmptyState
          title="Visibility not measured"
          body="Connect Gemini, Perplexity, or ChatGPT to compare rankings across buyer questions."
          ctaLabel="Connect engine"
          onCta={() => setScanModalOpen(true, true)}
          showEngines
        />
      </section>
    );
  }

  if (probes.length === 0) return null;

  const multiEngine = new Set(probes.map((p) => p.engine)).size > 1;
  const competitors = [...report.visibility.competitor_shares]
    .filter((s) => !s.is_target_brand && !same(s.name, report.brand_name))
    .sort((a, b) => b.mentions - a.mentions)
    .map((s) => s.name);

  const columns = [
    { name: report.brand_name, isTarget: true },
    ...competitors.slice(0, MAX_BRAND_COLUMNS - 1).map((name) => ({ name, isTarget: false })),
  ];

  const openAnswers = () => {
    setRenderDimension("2d");
    setActiveWorkspace("constellation");
  };

  return (
    <section
      className="rounded-card border border-line bg-surface p-5"
      aria-labelledby="grid-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="grid-heading" className="text-title-sm text-ink">
          Who AI recommends
        </h2>
        <button
          type="button"
          onClick={openAnswers}
          className="inline-flex min-h-[32px] items-center gap-1 text-body-sm font-medium text-accent-ink hover:underline"
        >
          <span>Read full answers</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>

      {hoveredCell && (
        <div className="mt-3 rounded-btn bg-subtle px-3 py-2 text-body-sm text-ink-2">
          <strong className="text-ink">
            {hoveredCell.brand} (#{hoveredCell.rank}):
          </strong>{" "}
          {hoveredCell.excerpt}
        </div>
      )}

      <div className="relative mt-3 overflow-x-auto">
        <table className="w-full min-w-[540px] border-separate border-spacing-[2px]">
          <caption className="sr-only">
            Brand ranking per AI answer. A dash means not mentioned.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="px-2 pb-2 text-left text-caption text-muted">
                Question
              </th>
              {columns.map((col) => (
                <th
                  key={col.name}
                  scope="col"
                  className={`w-[96px] px-1 pb-2 text-center text-caption ${
                    col.isTarget ? "text-accent-ink" : "text-muted"
                  }`}
                >
                  <span className="block truncate">{col.name}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {probes.map((probe, rowIdx) => (
              <tr key={`${probe.engine}-${rowIdx}`} className="h-[44px]">
                <th
                  scope="row"
                  className="max-w-[320px] rounded-control bg-canvas px-3 py-2 text-left align-middle font-normal"
                >
                  <div className="flex items-center gap-2">
                    {multiEngine && (
                      <span title={engineDisplayName(probe.engine)}>
                        <EngineLogo engine={probe.engine} size={14} />
                      </span>
                    )}
                    <span className="truncate text-body-sm font-medium text-ink">
                      {probe.prompt}
                    </span>
                  </div>
                </th>
                {columns.map((col) => {
                  const rank = probe.error ? null : rankIn(probe, col.name, col.isTarget);
                  if (!rank) {
                    return (
                      <td key={col.name} className="rounded-control text-center text-body-sm text-muted">
                        —
                      </td>
                    );
                  }
                  const level = rank === 1 ? 1 : rank === 2 ? 2 : 3;
                  const cellStyle = col.isTarget
                    ? {
                        background: `var(--heat-${level})`,
                        color: `var(--heat-${level}-ink)`,
                      }
                    : undefined;
                  const compClass = !col.isTarget
                    ? rank === 1
                      ? "bg-competitor text-white"
                      : rank === 2
                        ? "bg-competitor/60 text-ink"
                        : "bg-competitor/30 text-ink"
                    : "";

                  return (
                    <td
                      key={col.name}
                      onMouseEnter={() =>
                        setHoveredCell({
                          key: `${rowIdx}-${col.name}`,
                          brand: col.name,
                          rank,
                          excerpt: excerptFor(probe.raw_answer, col.name),
                        })
                      }
                      onMouseLeave={() => setHoveredCell(null)}
                      style={cellStyle}
                      className={`rounded-control text-center font-mono text-body-sm font-semibold tabular-nums ${compClass}`}
                    >
                      #{rank}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-surface to-transparent sm:hidden"
        />
      </div>
    </section>
  );
}
