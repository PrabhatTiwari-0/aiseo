"use client";

import { useEffect, useState } from "react";

import { fetchBrandTrends } from "@/lib/api";
import type { BrandTrendPoint, ScanReport } from "@/types/aiseo";

function TrendLineChart({ points }: { points: BrandTrendPoint[] }) {
  const width = 720;
  const height = 210;
  const padX = 36;
  const padY = 22;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const toPath = (values: number[]) =>
    values
      .map((v, idx) => {
        const x = padX + (values.length === 1 ? innerW / 2 : (idx / (values.length - 1)) * innerW);
        const y = padY + innerH - (Math.max(0, Math.min(100, v)) / 100) * innerH;
        return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
      {[0, 25, 50, 75, 100].map((tick) => {
        const y = padY + innerH - (tick / 100) * innerH;
        return (
          <g key={tick}>
            <line
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="var(--border)"
              strokeDasharray="3 3"
            />
            <text x={4} y={y + 4} fill="var(--muted)" fontSize="10" fontFamily="monospace">
              {tick}
            </text>
          </g>
        );
      })}

      <path d={toPath(points.map((p) => p.readiness_score))} fill="none" stroke="var(--warning)" strokeWidth="1.8" />
      <path d={toPath(points.map((p) => p.visibility_score))} fill="none" stroke="var(--success)" strokeWidth="2.2" />
      <path d={toPath(points.map((p) => p.overall_score))} fill="none" stroke="var(--accent)" strokeWidth="2.5" />

      {points.map((p, idx) => {
        const x = padX + (points.length === 1 ? innerW / 2 : (idx / (points.length - 1)) * innerW);
        const yOverall = padY + innerH - (p.overall_score / 100) * innerH;
        const yVis = padY + innerH - (p.visibility_score / 100) * innerH;
        const yReady = padY + innerH - (p.readiness_score / 100) * innerH;
        return (
          <g key={p.scan_id}>
            <circle cx={x} cy={yReady} r="3" fill="var(--warning)" />
            <circle cx={x} cy={yVis} r="3" fill="var(--success)" />
            <circle cx={x} cy={yOverall} r="3.8" fill="var(--accent)" />
            <text
              x={x}
              y={height - 4}
              textAnchor="middle"
              fill="var(--muted)"
              fontSize="10"
              fontFamily="monospace"
            >
              {p.created_at.slice(5, 10)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function TrendsView({ report }: { report: ScanReport }) {
  const [points, setPoints] = useState<BrandTrendPoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchBrandTrends(report.brand_name)
      .then((data) => {
        if (!data.length) {
          setPoints([
            {
              scan_id: report.id,
              created_at: report.created_at,
              url: report.url,
              overall_score: report.overall_score,
              readiness_score: report.technical_audit.readiness_score,
              visibility_score: report.visibility.visibility_score,
              mention_rate_pct: report.visibility.mention_rate_pct,
              mode: report.visibility.mode,
            },
          ]);
        } else {
          setPoints(data);
        }
      })
      .finally(() => setLoading(false));
  }, [report]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="border-b border-line pb-4">
        <div className="font-mono text-[10px] uppercase tracking-wider text-accent">
          Multi-Engine &amp; Historical Tracking
        </div>
        <h2 className="mt-1 text-lg font-semibold text-ink">
          Engine Parity &amp; Visibility Trends — {report.brand_name}
        </h2>
        <p className="text-[13px] text-ink-2">
          Compare performance across Gemini, Perplexity, and ChatGPT Search, and track score progression across scans.
        </p>
      </div>

      {report.visibility.engine_breakdown.length > 0 && (
        <section className="grid gap-3 md:grid-cols-3">
          {report.visibility.engine_breakdown.map((eb) => (
            <div key={eb.engine} className="rounded-[10px] border border-line bg-surface p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase text-ink">
                  {eb.engine}
                </span>
                <span className="rounded-[6px] border border-line bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-2">
                  {eb.prompt_count} prompt(s)
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold tabular-nums text-ink">
                  {eb.visibility_score}/100
                </span>
                <span className="text-xs text-success">{eb.mention_rate_pct}% mentions</span>
              </div>
              <div className="mt-1 truncate font-mono text-[11px] text-muted">
                {eb.model_used} · {eb.avg_rank ? `Avg Rank #${eb.avg_rank}` : "Unranked"}
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="rounded-[10px] border border-line bg-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted">
            Score Progression ({points.length} snapshot{points.length === 1 ? "" : "s"})
          </h3>
          <div className="flex items-center gap-4 text-[11px] text-ink-2">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-accent" /> Overall
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-success" /> Visibility
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-warning" /> Tech Readiness
            </span>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-muted">Loading trend data...</div>
        ) : (
          <>
            <TrendLineChart points={points} />
            {points.length === 1 && (
              <p className="mt-3 border-t border-line/60 pt-3 font-mono text-[11px] text-muted">
                1 snapshot recorded — run a follow-up scan after deploying fixes to plot score progression over time.
              </p>
            )}
          </>
        )}
      </section>

      <section className="overflow-x-auto rounded-[10px] border border-line bg-surface">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-4 py-2.5">Timestamp</th>
              <th className="px-4 py-2.5">Overall</th>
              <th className="px-4 py-2.5">Readiness</th>
              <th className="px-4 py-2.5">Visibility</th>
              <th className="px-4 py-2.5">Mention Rate</th>
              <th className="px-4 py-2.5">Mode</th>
            </tr>
          </thead>
          <tbody>
            {points.map((pt) => (
              <tr key={pt.scan_id} className="border-b border-line/60 last:border-0">
                <td className="px-4 py-2.5 font-mono text-[11px] text-ink-2">
                  {pt.created_at.slice(0, 19).replace("T", " ")}
                </td>
                <td className="px-4 py-2.5 font-mono font-semibold text-accent">{pt.overall_score}</td>
                <td className="px-4 py-2.5 font-mono text-ink">{pt.readiness_score}</td>
                <td className="px-4 py-2.5 font-mono text-success">{pt.visibility_score}</td>
                <td className="px-4 py-2.5 font-mono text-ink-2">{pt.mention_rate_pct}%</td>
                <td className="px-4 py-2.5 font-mono text-[11px] text-muted">{pt.mode}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
