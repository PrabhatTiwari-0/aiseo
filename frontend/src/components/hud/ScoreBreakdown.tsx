"use client";

import { AlertTriangle, CheckCircle2, ChevronRight, XCircle } from "lucide-react";

import { useAiseoStore } from "@/store/useAiseoStore";
import type { ScanReport, ScoreComponent } from "@/types/aiseo";

/** Index of each category's layer in the Site Audit view (buildXRayLayers order). */
const XRAY_LAYER: Record<ScoreComponent["category"], number> = {
  crawlers: 0,
  rendering: 1,
  schema: 2,
  llms_txt: 3,
  content: 4,
};

type Level = "full" | "partial" | "low";

function levelOf(c: ScoreComponent): Level {
  if (c.earned >= c.max_points) return "full";
  return c.earned / c.max_points >= 0.5 ? "partial" : "low";
}

// Meter: the fill carries severity; the track is a light step of the same hue.
const METER: Record<Level, { fill: string; track: string }> = {
  full: { fill: "bg-success", track: "bg-success/15" },
  partial: { fill: "bg-warning", track: "bg-warning/15" },
  low: { fill: "bg-error", track: "bg-error/15" },
};

function LevelIcon({ level }: { level: Level }) {
  if (level === "full") return <CheckCircle2 className="h-4 w-4 text-success" aria-label="Full marks" />;
  if (level === "partial") return <AlertTriangle className="h-4 w-4 text-warning" aria-label="Partly met" />;
  return <XCircle className="h-4 w-4 text-error" aria-label="Mostly missing" />;
}

export function ScoreBreakdown({ report }: { report: ScanReport }) {
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setSelectedXRayLayer = useAiseoStore((s) => s.setSelectedXRayLayer);

  const audit = report.technical_audit;
  const vis = report.visibility;
  const prompts = vis.prompt_results;
  const mentioned = prompts.filter((p) => p.brand_mentioned).length;
  const components = [...(audit.score_breakdown ?? [])].sort(
    (a, b) => b.max_points - b.earned - (a.max_points - a.earned),
  );
  const pointsLost = components.reduce((sum, c) => sum + (c.max_points - c.earned), 0);

  const openLayer = (c: ScoreComponent) => {
    setSelectedXRayLayer(XRAY_LAYER[c.category]);
    setActiveWorkspace("xray");
  };

  return (
    <section
      className="rounded-[12px] border border-line bg-surface p-5"
      aria-labelledby="scorecard-heading"
    >
      <h2 id="scorecard-heading" className="text-[15px] font-semibold text-ink">
        Why your score is {report.overall_score}
      </h2>

      <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <div className="text-[12px] text-ink-2">Overall AI search score</div>
          <div className="flex items-baseline gap-1">
            <span className="text-[52px] font-semibold leading-none tracking-[-0.03em] text-ink">
              {report.overall_score}
            </span>
            <span className="text-[15px] text-muted">/100</span>
          </div>
        </div>

        <dl className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:min-w-[300px] sm:flex-1">
          <div className="rounded-[8px] border border-line bg-canvas p-3">
            <dt className="text-[12px] text-ink-2">AI visibility · 55% of score</dt>
            <dd className="mt-0.5 text-[20px] font-semibold text-ink">
              {vis.visibility_score}
              <span className="text-[12px] font-normal text-muted">/100</span>
            </dd>
            <dd className="text-[12px] text-ink-2">
              Mentioned in {mentioned} of {prompts.length}
              {vis.avg_rank ? ` · avg rank #${vis.avg_rank}` : ""}
            </dd>
          </div>
          <div className="rounded-[8px] border border-line bg-canvas p-3">
            <dt className="text-[12px] text-ink-2">Site readiness · 45% of score</dt>
            <dd className="mt-0.5 text-[20px] font-semibold text-ink">
              {audit.readiness_score}
              <span className="text-[12px] font-normal text-muted">/100</span>
            </dd>
            <dd className="text-[12px] text-ink-2">
              {pointsLost > 0 ? `${pointsLost} points to win back below` : "Full marks"}
            </dd>
          </div>
        </dl>
      </div>

      {components.length > 0 && (
        <div className="mt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-ink">Site readiness, by area</h3>
            {pointsLost > 0 && (
              <button
                type="button"
                onClick={() => setActiveWorkspace("fixes")}
                className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline"
              >
                Fix these in your action plan
                <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
          </div>
          <p className="text-[12px] text-ink-2">Biggest gaps first. Select a row to see the details.</p>

          <ul className="mt-2 divide-y divide-line">
            {components.map((c) => {
              const level = levelOf(c);
              const lost = c.max_points - c.earned;
              const pct = (c.earned / c.max_points) * 100;
              return (
                <li key={c.category}>
                  <button
                    type="button"
                    onClick={() => openLayer(c)}
                    className="group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 rounded-[6px] px-1 py-2.5 text-left transition-colors hover:bg-subtle sm:grid-cols-[auto_minmax(0,1fr)_140px_auto]"
                  >
                    <span className="mt-0.5">
                      <LevelIcon level={level} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium text-ink">{c.label}</span>
                      <span className="block text-[12px] leading-snug text-ink-2">{c.summary}</span>
                    </span>
                    <span
                      className={`col-start-2 row-start-2 h-2 overflow-hidden rounded-full sm:col-start-3 sm:row-start-1 sm:mt-1.5 ${METER[level].track}`}
                      role="meter"
                      aria-valuemin={0}
                      aria-valuemax={c.max_points}
                      aria-valuenow={c.earned}
                      aria-label={`${c.label}: ${c.earned} of ${c.max_points} points`}
                    >
                      <span
                        className={`block h-full rounded-full ${METER[level].fill}`}
                        style={{ width: `${pct}%` }}
                      />
                    </span>
                    <span className="flex items-center gap-1 text-right">
                      <span className="text-[13px] tabular-nums text-ink">
                        {c.earned}
                        <span className="text-muted">/{c.max_points}</span>
                      </span>
                      <span
                        className={`w-9 text-[12px] tabular-nums ${lost ? "text-ink-2" : "text-muted"}`}
                      >
                        {lost ? `−${lost}` : ""}
                      </span>
                      <ChevronRight
                        className="h-3.5 w-3.5 text-muted transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
