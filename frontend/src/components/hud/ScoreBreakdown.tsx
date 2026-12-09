"use client";

import { ChevronRight } from "lucide-react";

import { Meter, StatusPill } from "@/components/hud/ui";
import { LAYER_META, LAYER_ORDER, layerScore, severity } from "@/lib/layers";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { ScanReport } from "@/types/aiseo";

export function ScoreBreakdown({ report }: { report: ScanReport }) {
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setSelectedXRayLayer = useAiseoStore((s) => s.setSelectedXRayLayer);

  const audit = report.technical_audit;
  const rows = LAYER_ORDER.map((cat, idx) => {
    const sc = layerScore(audit, cat);
    return {
      category: cat,
      index: idx,
      meta: LAYER_META[cat],
      ...sc,
      lost: Math.max(0, sc.max - sc.earned),
    };
  }).sort((a, b) => b.lost - a.lost);

  return (
    <section
      className="rounded-card border border-line bg-surface p-5"
      aria-labelledby="scorecard-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="scorecard-heading" className="text-title-sm text-ink">
          Site readiness by area
        </h2>
        <button
          type="button"
          onClick={() => setActiveWorkspace("fixes")}
          className="inline-flex min-h-[32px] items-center gap-1 text-body-sm font-medium text-accent-ink hover:underline"
        >
          <span>Open action plan</span>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>

      <ul className="mt-3 divide-y divide-line">
        {rows.map((row) => {
          const Icon = row.meta.icon;
          const sev = severity(row.earned, row.max);
          return (
            <li key={row.category}>
              <button
                type="button"
                onClick={() => {
                  setSelectedXRayLayer(row.index);
                  setActiveWorkspace("xray");
                }}
                className="group grid min-h-[52px] w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-control px-2 py-2.5 text-left transition-colors hover:bg-neutral-subtle/60 sm:grid-cols-[auto_minmax(0,1fr)_160px_auto]"
              >
                <Icon className="h-4 w-4 text-muted" aria-hidden />

                <div className="min-w-0">
                  <div className="truncate text-body font-medium text-ink">{row.meta.name}</div>
                  <div className="truncate text-body-sm text-ink-2">{row.summary}</div>
                </div>

                <div className="hidden sm:block">
                  <Meter value={row.earned} max={row.max} showLost />
                </div>

                <div className="flex items-center gap-2">
                  <StatusPill tone={sev}>
                    <span className="font-mono tabular-nums">
                      {row.earned}/{row.max}
                    </span>
                  </StatusPill>
                  <ChevronRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
