"use client";

import { ArrowRight } from "lucide-react";

import { ENGINE_LABELS } from "@/components/hud/AnswerCard";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { PromptProbeResult, ScanReport } from "@/types/aiseo";

const MAX_BRAND_COLUMNS = 5;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Rank of `brand` in this answer (1-based), or null if not mentioned. */
function rankIn(probe: PromptProbeResult, brand: string, isTarget: boolean): number | null {
  if (isTarget) {
    if (!probe.brand_mentioned) return null;
    if (probe.brand_rank) return probe.brand_rank;
  }
  const idx = probe.mentioned_brands.findIndex((b) => same(b, brand));
  return idx >= 0 ? idx + 1 : null;
}

function heatLevel(rank: number) {
  return rank === 1 ? 1 : rank === 2 ? 2 : 3;
}

function HeatSwatch({ level, label }: { level: 1 | 2 | 3; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="h-3 w-3 rounded-[3px]"
        style={{ background: `var(--heat-${level})` }}
        aria-hidden
      />
      {label}
    </span>
  );
}

export function PromptBrandGrid({ report }: { report: ScanReport }) {
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setRenderDimension = useAiseoStore((s) => s.setRenderDimension);

  const probes = report.visibility.prompt_results;
  const multiEngine = new Set(probes.map((p) => p.engine)).size > 1;

  // Columns: the target brand first, then competitors by share of voice.
  const competitors = [...report.visibility.competitor_shares]
    .filter((s) => !s.is_target_brand && !same(s.name, report.brand_name))
    .sort((a, b) => b.mentions - a.mentions)
    .map((s) => s.name);
  const columns = [
    { name: report.brand_name, isTarget: true },
    ...competitors.slice(0, MAX_BRAND_COLUMNS - 1).map((name) => ({ name, isTarget: false })),
  ];
  const hiddenBrands = Math.max(0, competitors.length - (MAX_BRAND_COLUMNS - 1));

  const openAnswers = () => {
    setRenderDimension("2d");
    setActiveWorkspace("constellation");
  };

  if (probes.length === 0) return null;

  return (
    <section
      className="rounded-[12px] border border-line bg-surface p-5"
      aria-labelledby="grid-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="grid-heading" className="text-[15px] font-semibold text-ink">
            Who AI recommends, question by question
          </h2>
          <p className="mt-0.5 text-[12px] text-ink-2">
            The rank each brand got in each answer. Stronger shading means ranked higher.
          </p>
        </div>
        <button
          type="button"
          onClick={openAnswers}
          className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline"
        >
          Read the full answers
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-2" aria-hidden>
        <HeatSwatch level={1} label="Ranked #1" />
        <HeatSwatch level={2} label="#2" />
        <HeatSwatch level={3} label="#3 or lower" />
        <span className="inline-flex items-center gap-1.5">
          <span className="text-muted">—</span> not mentioned
        </span>
      </div>

      {/* `relative` keeps the absolutely positioned sr-only labels inside the scroll area. */}
      <div className="relative mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] border-separate border-spacing-[2px] text-[13px]">
          <caption className="sr-only">
            Rank of each brand in each AI answer. A dash means the brand was not mentioned.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="px-2 pb-1.5 text-left text-[12px] font-medium text-ink-2">
                Buyer question
              </th>
              {columns.map((col) => (
                <th
                  key={col.name}
                  scope="col"
                  className={`w-[88px] px-1 pb-1.5 text-center text-[12px] ${
                    col.isTarget ? "font-semibold text-ink" : "font-medium text-ink-2"
                  }`}
                >
                  <span className="line-clamp-2">{col.name}</span>
                  {col.isTarget && <span className="block text-[11px] font-normal text-muted">you</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {probes.map((probe, rowIdx) => (
              <tr key={`${probe.engine}-${rowIdx}`}>
                <th
                  scope="row"
                  className="max-w-[320px] rounded-[6px] bg-canvas px-2 py-2 text-left align-middle font-normal"
                >
                  {multiEngine && (
                    <span className="block text-[11px] text-muted">{ENGINE_LABELS[probe.engine]}</span>
                  )}
                  <span className="line-clamp-2 text-ink">{probe.prompt}</span>
                </th>
                {columns.map((col) => {
                  if (probe.error) {
                    return (
                      <td key={col.name} className="text-center text-[12px] text-muted">
                        failed
                      </td>
                    );
                  }
                  const rank = rankIn(probe, col.name, col.isTarget);
                  const label = rank
                    ? `${col.name} ranked #${rank} for "${probe.prompt}"`
                    : `${col.name} not mentioned for "${probe.prompt}"`;
                  if (!rank) {
                    return (
                      <td
                        key={col.name}
                        title={label}
                        className="rounded-[6px] text-center text-muted"
                      >
                        <span aria-hidden>—</span>
                        <span className="sr-only">not mentioned</span>
                      </td>
                    );
                  }
                  const level = heatLevel(rank);
                  return (
                    <td
                      key={col.name}
                      title={label}
                      className={`rounded-[6px] text-center font-semibold tabular-nums ${
                        col.isTarget ? "ring-1 ring-inset ring-ink/25" : ""
                      }`}
                      style={{
                        background: `var(--heat-${level})`,
                        color: `var(--heat-${level}-ink)`,
                      }}
                    >
                      #{rank}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hiddenBrands > 0 && (
        <p className="mt-2 text-[12px] text-muted">
          {hiddenBrands} more brand{hiddenBrands === 1 ? "" : "s"} mentioned less often — see Share
          of voice.
        </p>
      )}
    </section>
  );
}
