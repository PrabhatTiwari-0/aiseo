"use client";

import { CalendarClock } from "lucide-react";
import { useEffect, useState } from "react";

import {
  DataTable,
  type DataTableColumn,
  EmptyState,
  EngineLogo,
  type KpiTileProps,
  PageHeader,
  StatusPill,
  pushToast,
} from "@/components/hud/ui";
import {
  createSchedule,
  deleteSchedule,
  EXAMPLE_SCAN_ID,
  fetchBrandTrends,
  fetchSchedules,
  fetchScanWithGraph,
  type ScanSchedule,
} from "@/lib/api";
import { visibilityState } from "@/lib/layers";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { BrandTrendPoint, ScanReport } from "@/types/aiseo";

function formatLongDate(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

function formatAxisDate(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(iso));
  } catch {
    return iso.slice(5, 10);
  }
}

function TrendLineChart({
  points,
  showTarget,
  drawReadiness,
  hideAxisDates = false,
  onSelectScan,
}: {
  points: BrandTrendPoint[];
  showTarget: boolean;
  drawReadiness: boolean;
  hideAxisDates?: boolean;
  onSelectScan?: (scanId: string) => void;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 720;
  const height = 220;
  const padX = 40;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const getX = (idx: number) =>
    padX + (points.length <= 1 ? innerW / 2 : (idx / (points.length - 1)) * innerW);
  const getY = (v: number) => padY + innerH - (Math.max(0, Math.min(100, v)) / 100) * innerH;

  const toPath = (values: number[]) =>
    values
      .map((v, idx) => `${idx === 0 ? "M" : "L"}${getX(idx).toFixed(1)},${getY(v).toFixed(1)}`)
      .join(" ");

  const measuredVis = points
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.visibility_score !== null && p.mode !== "demo");

  const visPath = measuredVis
    .map(({ p, idx }, i) => `${i === 0 ? "M" : "L"}${getX(idx).toFixed(1)},${getY(p.visibility_score!).toFixed(1)}`)
    .join(" ");

  const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
  const benchmarkY = getY(80);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="var(--border)" strokeDasharray="3 3" />
              <text x={4} y={y + 4} fill="var(--muted)" fontSize="12" fontFamily="var(--font-sans)">
                {tick}
              </text>
            </g>
          );
        })}

        {showTarget && (
          <>
            <line
              x1={padX}
              y1={benchmarkY}
              x2={width - padX}
              y2={benchmarkY}
              stroke="var(--accent-ink)"
              strokeOpacity="0.45"
              strokeDasharray="5 4"
            />
            <text
              x={width - padX}
              y={benchmarkY - 6}
              textAnchor="end"
              fill="var(--accent-ink)"
              fontSize="12"
              fontFamily="var(--font-sans)"
            >
              Target 80
            </text>
          </>
        )}

        {drawReadiness && (
          <path d={toPath(points.map((p) => p.readiness_score))} fill="none" stroke="var(--warning)" strokeWidth="2" />
        )}
        {visPath && <path d={visPath} fill="none" stroke="var(--success-ink)" strokeWidth="2.2" />}
        <path d={toPath(points.map((p) => p.overall_score))} fill="none" stroke="var(--accent-solid)" strokeWidth="2.5" />

        {hoverIdx !== null && (
          <line
            x1={getX(hoverIdx)}
            y1={padY}
            x2={getX(hoverIdx)}
            y2={padY + innerH}
            stroke="var(--border)"
          />
        )}

        {points.map((p, idx) => {
          const x = getX(idx);
          const isDemo = p.mode === "demo" || p.visibility_score === null;
          return (
            <g
              key={p.scan_id}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => onSelectScan?.(p.scan_id)}
              className="cursor-pointer"
            >
              <rect x={x - 16} y={padY} width={32} height={innerH} fill="transparent" />
              {drawReadiness && (
                <circle cx={x} cy={getY(p.readiness_score)} r={hoverIdx === idx ? 5 : 3.5} fill="var(--warning)" />
              )}
              {!isDemo && p.visibility_score !== null && (
                <circle
                  cx={x}
                  cy={getY(p.visibility_score)}
                  r={hoverIdx === idx ? 5 : 3.5}
                  fill="var(--success-ink)"
                />
              )}
              <circle cx={x} cy={getY(p.overall_score)} r={hoverIdx === idx ? 6 : 4} fill="var(--accent-solid)" />
              {!hideAxisDates && (
                <text
                  x={x}
                  y={height - 2}
                  textAnchor="middle"
                  fill="var(--muted)"
                  fontSize="12"
                  fontFamily="var(--font-sans)"
                >
                  {formatAxisDate(p.created_at)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {activePoint && (
        <div className="mt-3 flex flex-wrap items-center gap-4 rounded-btn border border-line bg-canvas px-3 py-2 text-body-sm text-ink">
          <span className="font-medium">{formatLongDate(activePoint.created_at)}</span>
          <span className="font-mono tabular-nums text-accent-ink">Overall {activePoint.overall_score}</span>
          {drawReadiness && (
            <span className="font-mono tabular-nums text-warning-ink">Readiness {activePoint.readiness_score}</span>
          )}
          {activePoint.mode !== "demo" && activePoint.visibility_score !== null && (
            <span className="font-mono tabular-nums text-success-ink">
              Visibility {activePoint.visibility_score}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function TrendsView({ report }: { report: ScanReport }) {
  const health = useAiseoStore((s) => s.health);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);

  const [points, setPoints] = useState<BrandTrendPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [showTarget, setShowTarget] = useState(false);
  const [schedule, setSchedule] = useState<ScanSchedule | null>(null);
  const [togglingSchedule, setTogglingSchedule] = useState(false);

  const isExample = report.id === EXAMPLE_SCAN_ID;

  useEffect(() => {
    if (isExample) {
      setSchedule(null);
      return;
    }
    fetchSchedules()
      .then((list) => {
        const match = list.find((s) => s.brand_name.toLowerCase() === report.brand_name.toLowerCase()) ?? null;
        setSchedule(match);
      })
      .catch(() => {});
  }, [isExample, report.brand_name]);

  useEffect(() => {
    setLoading(true);
    fetchBrandTrends(report.brand_name)
      .then(setPoints)
      .catch(() => setPoints([]))
      .finally(() => setLoading(false));
  }, [report.brand_name, report.id]);

  const handleToggleSchedule = async () => {
    if (togglingSchedule || isExample) return;
    setTogglingSchedule(true);
    try {
      if (schedule) {
        await deleteSchedule(schedule.id);
        setSchedule(null);
        pushToast("Weekly schedule paused", { tone: "info" });
      } else {
        const created = await createSchedule({
          url: report.url,
          brand_name: report.brand_name,
          cadence: "weekly",
        });
        setSchedule(created);
        pushToast("Weekly auto-track enabled", { tone: "success" });
      }
    } catch {
      pushToast("Could not update schedule", { tone: "error" });
    } finally {
      setTogglingSchedule(false);
    }
  };

  const openScan = async (scanId: string) => {
    try {
      const data = await fetchScanWithGraph(scanId);
      setReportAndGraph(data.report, data.graph);
    } catch {
      pushToast("Could not load scan", { tone: "error" });
    }
  };

  const visState = visibilityState(report);
  const visMeasured = visState === "measured";
  const firstPt = points[0];
  const lastPt = points[points.length - 1];
  const hasRealProgression =
    points.length >= 2 &&
    points.some(
      (p) =>
        p.overall_score !== firstPt?.overall_score ||
        p.readiness_score !== firstPt?.readiness_score ||
        (p.visibility_score ?? null) !== (firstPt?.visibility_score ?? null),
    );
  const hasMeasuredSeries = points.some((p) => p.visibility_score !== null && p.mode !== "demo");
  const drawReadiness = points.some((p) => p.readiness_score !== p.overall_score);

  const prompts = report.visibility.prompt_results;
  const mentioned = prompts.filter((p) => p.brand_mentioned).length;
  const shares = [...report.visibility.competitor_shares].sort((a, b) => b.share_pct - a.share_pct);
  const sovRank = shares.findIndex((s) => s.is_target_brand) + 1;

  const kpis: KpiTileProps[] = visMeasured
    ? [
        {
          label: "Overall",
          value: report.overall_score,
          suffix: "/100",
          delta: firstPt && lastPt ? lastPt.overall_score - firstPt.overall_score : undefined,
          spark: points.map((p) => p.overall_score),
        },
        {
          label: "Site readiness",
          value: report.technical_audit.readiness_score,
          suffix: "/100",
          delta: firstPt && lastPt ? lastPt.readiness_score - firstPt.readiness_score : undefined,
          spark: points.map((p) => p.readiness_score),
        },
        {
          label: "Mention rate",
          value: `${mentioned}/${prompts.length}`,
          spark: hasMeasuredSeries
            ? points.filter((p) => p.mode !== "demo" && p.visibility_score !== null).map((p) => p.mention_rate_pct)
            : undefined,
        },
        {
          label: "Share-of-voice rank",
          value: sovRank > 0 ? `#${sovRank} of ${shares.length}` : "Not ranked",
        },
      ]
    : [
        {
          label: "Overall (Readiness only)",
          value: report.technical_audit.readiness_score,
          suffix: "/100",
          delta: firstPt && lastPt ? lastPt.readiness_score - firstPt.readiness_score : undefined,
          spark: points.map((p) => p.readiness_score),
        },
        {
          label: "Mentioned in",
          value: visState === "simulated" ? `${mentioned}/${prompts.length}` : "0 answers",
          status: visState === "simulated" ? "simulated" : undefined,
          badge: visState === "simulated" ? "Simulated" : undefined,
        },
      ];

  const enginePills = (["gemini", "perplexity", "openai"] as const).map((eng) => {
    const eb = report.visibility.engine_breakdown.find((b) => b.engine === eng);
    const engineProbes = prompts.filter((p) => p.engine === eng);
    const simulated = engineProbes.length > 0 && engineProbes.every((p) => p.mode === "demo");
    const configured =
      eng === "gemini"
        ? health?.gemini_configured
        : eng === "perplexity"
          ? health?.perplexity_configured
          : health?.openai_configured;
    const mentionCount = engineProbes.filter((p) => p.brand_mentioned).length;
    return { eng, eb, simulated, configured, mentionCount, total: engineProbes.length };
  });

  const columns: Array<DataTableColumn<BrandTrendPoint>> = [
    {
      key: "date",
      header: "Scanned",
      render: (pt) => <span className="text-body-sm tabular-nums text-ink">{formatLongDate(pt.created_at)}</span>,
    },
    {
      key: "overall",
      header: "Overall",
      render: (pt) => <span className="font-sans text-body-sm font-semibold tabular-nums text-ink">{pt.overall_score}</span>,
    },
    {
      key: "readiness",
      header: "Readiness",
      render: (pt) => <span className="font-sans text-body-sm tabular-nums text-ink-2">{pt.readiness_score}</span>,
    },
    {
      key: "visibility",
      header: "Visibility",
      render: (pt) => {
        const isDemo = pt.mode === "demo" || pt.visibility_score === null;
        return isDemo ? (
          <span className="text-body-sm text-ink-2">Not measured</span>
        ) : (
          <span className="font-mono text-body-sm tabular-nums text-success-ink">{pt.visibility_score}</span>
        );
      },
    },
    {
      key: "mode",
      header: "Mode",
      render: (pt) => (pt.mode === "demo" ? <StatusPill tone="simulated">Simulated</StatusPill> : null),
    },
  ];

  const emptyHeadline =
    points.length >= 2 && !hasRealProgression
      ? `No change between your ${points.length} scans yet`
      : "Trends appear after your second scan";

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Trends"
        tooltip="Score history across scans for this brand."
        kpis={kpis}
      />

      {/* Engine comparison pills (sans font per D7) */}
      <div className="flex flex-wrap items-center gap-2">
        {enginePills.map(({ eng, eb, simulated, configured, mentionCount, total }) => {
          const name = eng === "gemini" ? "Gemini" : eng === "perplexity" ? "Perplexity" : "OpenAI";
          const connectedReal = eb && !simulated;
          return (
            <button
              key={eng}
              type="button"
              onClick={() => setScanModalOpen(true, true)}
              className="inline-flex min-h-[32px] items-center gap-2 rounded-btn border border-line bg-surface px-3 py-1.5 text-body-sm text-ink transition-colors hover:bg-neutral-subtle"
            >
              <EngineLogo engine={eng} size={15} />
              <span className="font-medium">{name}</span>
              <span className="font-sans tabular-nums text-caption text-ink-2">
                {connectedReal
                  ? `${mentionCount} of ${total}`
                  : simulated
                    ? "Simulated"
                    : configured
                      ? "Ready"
                      : "Connect"}
              </span>
            </button>
          );
        })}
      </div>

      {/* Chart */}
      <section className="rounded-card border border-line bg-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-title-sm text-ink">Score progression</h2>
          {hasRealProgression && (
            <div className="flex flex-wrap items-center gap-4 text-caption text-ink-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-accent-solid" /> Overall
              </span>
              {drawReadiness && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-warning" /> Readiness
                </span>
              )}
              {hasMeasuredSeries && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-success-ink" /> Visibility
                </span>
              )}
              <label className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 text-caption text-ink-2">
                <input
                  type="checkbox"
                  checked={showTarget}
                  onChange={(e) => setShowTarget(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-line accent-accent"
                />
                <span>Target 80</span>
              </label>
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-12 text-center text-body-sm text-muted">Loading scans...</div>
        ) : !hasRealProgression ? (
          <div className="space-y-4">
            <EmptyState
              title={emptyHeadline}
              body="Ship a fix or schedule weekly scans to compare scores over time."
              ghostPreview={
                <div className="space-y-1 text-left">
                  <div className="text-caption text-muted">Example</div>
                  <TrendLineChart
                    drawReadiness={false}
                    hideAxisDates
                    points={[
                      {
                        scan_id: "p1",
                        created_at: "2026-12-01T10:00:00Z",
                        url: report.url,
                        overall_score: 50,
                        readiness_score: 50,
                        visibility_score: null,
                        mention_rate_pct: 0,
                        mode: "demo",
                      },
                      {
                        scan_id: "p2",
                        created_at: "2026-12-07T10:00:00Z",
                        url: report.url,
                        overall_score: 50,
                        readiness_score: 50,
                        visibility_score: null,
                        mention_rate_pct: 0,
                        mode: "demo",
                      },
                    ]}
                    showTarget={false}
                  />
                </div>
              }
            />
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                disabled={togglingSchedule || isExample}
                title={
                  isExample
                    ? "Example report is read-only. Run your own scan to schedule weekly tracking."
                    : undefined
                }
                onClick={() => void handleToggleSchedule()}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-btn border px-3 py-1.5 text-body-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  schedule
                    ? "border-accent bg-neutral-subtle text-accent-ink"
                    : "border-line bg-canvas text-ink hover:bg-neutral-subtle"
                }`}
              >
                <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                <span>
                  {isExample
                    ? "Schedule weekly scan (read-only)"
                    : schedule
                      ? "Weekly scan: On"
                      : "Schedule weekly scan"}
                </span>
              </button>
              {isExample && (
                <span className="text-caption text-muted">
                  Example report is read-only — run your own scan to schedule weekly tracking.
                </span>
              )}
            </div>
          </div>
        ) : (
          <TrendLineChart
            points={points}
            drawReadiness={drawReadiness}
            showTarget={showTarget}
            onSelectScan={(id) => void openScan(id)}
          />
        )}
      </section>

      <DataTable<BrandTrendPoint>
        rows={points}
        columns={columns}
        rowKey={(pt) => pt.scan_id}
        loading={loading}
        selectedKey={report.id}
        onSelectRow={(pt) => void openScan(pt.scan_id)}
        emptyState={
          <div className="rounded-card border border-line bg-surface p-5 text-center text-body-sm text-ink-2">
            {isExample
              ? "No saved scan history for this example report. Run your own scan to track scores over time."
              : "No saved scan history yet. Run a second scan or schedule weekly re-scans to see trends."}
          </div>
        }
      />
    </div>
  );
}
