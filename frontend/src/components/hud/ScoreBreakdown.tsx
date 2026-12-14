"use client";

import { ArrowRight, Check } from "lucide-react";

import { ContentChecklist } from "@/components/hud/ContentChecklist";
import { Meter, StatusPill } from "@/components/hud/ui";
import { LAYER_META, LAYER_ORDER, actionGain, layerScore, severity } from "@/lib/layers";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { ActionItem, ScanReport } from "@/types/aiseo";

const GRID =
  "md:grid md:grid-cols-[minmax(0,1.4fr)_150px_minmax(0,1fr)_64px_72px] md:items-center md:gap-4";

/**
 * Site readiness by area, merged with the fix that recovers each area's points.
 * One row per area, worst first: Area · score · top fix · effort · gain · Fix →.
 */
export function ScoreBreakdown({
  report,
  actions,
  loading,
  error,
  visMeasured,
}: {
  report: ScanReport;
  /** Open (unverified) action items. */
  actions: ActionItem[];
  loading: boolean;
  error: string | null;
  visMeasured: boolean;
}) {
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setSelectedXRayLayer = useAiseoStore((s) => s.setSelectedXRayLayer);
  const openFixItem = useAiseoStore((s) => s.openFixItem);

  const audit = report.technical_audit;
  const rows = LAYER_ORDER.map((cat, idx) => {
    const sc = layerScore(audit, cat);
    const fix = actions.find((a) => a.category === cat) ?? null;
    return {
      category: cat,
      index: idx,
      meta: LAYER_META[cat],
      ...sc,
      lost: Math.max(0, sc.max - sc.earned),
      fix,
      gain: fix ? actionGain(fix, visMeasured) : 0,
    };
  }).sort((a, b) => b.lost - a.lost);
  const maxGain = Math.max(1, ...rows.map((r) => r.gain));

  const openArea = (index: number) => {
    setSelectedXRayLayer(index);
    setActiveWorkspace("xray");
  };

  return (
    <section className="space-y-3" aria-labelledby="readiness-areas-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="readiness-areas-heading" className="text-title-sm text-ink">
          Where you lose points
        </h2>
        <button
          type="button"
          onClick={() => setActiveWorkspace("fixes")}
          className="inline-flex min-h-[32px] items-center gap-1 text-body-sm font-medium text-accent-ink hover:underline"
        >
          <span>Open action plan</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>

      {error && (
        <div className="rounded-card border border-error/30 bg-error-subtle p-3 text-body-sm text-error-ink">
          Couldn&apos;t load fixes: {error}
        </div>
      )}

      <div className="overflow-hidden rounded-card border border-line bg-surface">
        <div className={`hidden border-b border-line px-4 py-2.5 text-caption text-muted ${GRID}`}>
          <span>Area</span>
          <span>Score</span>
          <span>Top fix</span>
          <span>Gain</span>
          <span />
        </div>
        <ul className="divide-y divide-line">
          {rows.map((row) => {
            const Icon = row.meta.icon;
            const sev = severity(row.earned, row.max);
            return (
              <li key={row.category} className={`px-4 py-3 ${GRID}`}>
                {/* Area and reason */}
                <div className="flex min-w-0 items-start gap-3">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => openArea(row.index)}
                      className="text-left text-body font-medium text-ink hover:underline"
                    >
                      {row.meta.name}
                    </button>
                    <div className="mt-0.5">
                      {row.category === "content" && row.lost > 0 ? (
                        <ContentChecklist metrics={audit.answer_first} compact />
                      ) : (
                        <p className="text-body-sm text-ink-2">{row.summary}</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Score */}
                <div className="mt-2 flex items-center gap-2 pl-7 md:mt-0 md:pl-0">
                  <div className="w-16 shrink-0">
                    <Meter value={row.earned} max={row.max} showLost />
                  </div>
                  <StatusPill tone={sev} icon={null}>
                    <span className="font-mono tabular-nums">
                      {row.earned}/{row.max}
                    </span>
                  </StatusPill>
                </div>

                {/* Top fix and effort */}
                <div className="mt-2 min-w-0 pl-7 md:mt-0 md:pl-0">
                  {loading ? (
                    <div className="h-4 w-32 animate-pulse rounded bg-subtle" aria-hidden />
                  ) : row.fix ? (
                    <>
                      <div className="truncate text-body-sm font-medium text-ink" title={row.fix.title}>
                        {row.fix.title}
                      </div>
                      <div className="text-caption text-muted">{row.fix.effort}</div>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-body-sm text-success-ink">
                      <Check className="h-3.5 w-3.5" aria-hidden />
                      {row.lost > 0 ? "Fix verified" : "Full points"}
                    </span>
                  )}
                </div>

                {/* Gain and action */}
                <div className="mt-2 flex items-center justify-between gap-3 pl-7 md:contents">
                  <div className="flex items-center gap-2 md:block">
                    {row.fix && row.gain > 0 ? (
                      <>
                        <span className="font-mono text-body-sm font-medium tabular-nums text-success-ink">
                          +{row.gain}
                        </span>
                        <div className="w-12 md:mt-1">
                          <Meter value={row.gain} max={maxGain} showLost={false} tone="accent" />
                        </div>
                      </>
                    ) : (
                      <span className="text-body-sm text-muted">—</span>
                    )}
                  </div>
                  <div className="md:text-right">
                    {row.fix && (
                      <button
                        type="button"
                        onClick={() => openFixItem(row.category)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-control px-2 text-body-sm font-medium text-accent-ink hover:bg-neutral-subtle"
                      >
                        <span>Fix</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
