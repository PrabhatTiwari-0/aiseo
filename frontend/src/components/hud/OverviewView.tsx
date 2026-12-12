"use client";

import { ArrowDown, ArrowRight, ArrowUp, CheckCircle2, Circle, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { PromptBrandGrid } from "@/components/hud/PromptBrandGrid";
import { ScoreBreakdown } from "@/components/hud/ScoreBreakdown";
import { ShareOfVoice } from "@/components/hud/ShareOfVoice";
import {
  DataTable,
  type DataTableColumn,
  EngineLogo,
  engineDisplayName,
  KpiTile,
  Meter,
  PageHeader,
  StatusPill,
} from "@/components/hud/ui";
import { SiteIcon } from "@/components/hud/ui/SiteIcon";
import { EXAMPLE_SCAN_ID, fetchActionPlan, fetchBrandTrends, fetchOutreach, fetchSchedules } from "@/lib/api";
import { actionGain, visibilityState } from "@/lib/layers";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { ActionItem, BrandTrendPoint } from "@/types/aiseo";

function OverallProgressRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const size = 56;
  const sw = 8;
  const r = (size - sw) / 2;
  const cx = size / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  const stroke =
    clamped >= 75 ? "var(--accent-solid)" : clamped >= 45 ? "var(--warning)" : "var(--error)";

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90" aria-hidden>
      <circle cx={cx} cy={cx} r={r} fill="none" stroke="var(--border)" strokeWidth={sw} />
      <circle
        cx={cx}
        cy={cx}
        r={r}
        fill="none"
        stroke={stroke}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        className="transition-all duration-500"
      />
    </svg>
  );
}

export function OverviewView() {
  const report = useAiseoStore((s) => s.report);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const openFixItem = useAiseoStore((s) => s.openFixItem);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);

  const [openActions, setOpenActions] = useState<ActionItem[]>([]);
  const [allActions, setAllActions] = useState<ActionItem[]>([]);
  const [actionsLoading, setActionsLoading] = useState(true);
  const [actionsError, setActionsError] = useState<string | null>(null);
  const [trends, setTrends] = useState<BrandTrendPoint[]>([]);
  const [checklistDismissed, setChecklistDismissed] = useState(true);
  const [readAnswers, setReadAnswers] = useState(false);
  const [hasOutreach, setHasOutreach] = useState(false);
  const [hasSchedule, setHasSchedule] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      setChecklistDismissed(window.localStorage.getItem("aiseo.checklistDismissed") === "1");
      setReadAnswers(window.localStorage.getItem("aiseo.readAnswers") === "1");
    } catch {
      setChecklistDismissed(false);
    }
  }, []);

  useEffect(() => {
    if (!report) return;
    let cancelled = false;

    setActionsLoading(true);
    setActionsError(null);

    fetchActionPlan(report.id)
      .then((plan) => {
        if (cancelled) return;
        setAllActions(plan.items);
        const visMeasured = visibilityState(report) === "measured";
        const sorted = [...plan.items]
          .filter((i) => i.status !== "verified")
          .sort((a, b) => actionGain(b, visMeasured) - actionGain(a, visMeasured));
        setOpenActions(sorted);
        setActionsLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setAllActions([]);
          setOpenActions([]);
          setActionsError(err instanceof Error ? err.message : "Could not load action plan.");
          setActionsLoading(false);
        }
      });

    fetchBrandTrends(report.brand_name)
      .then((pts) => {
        if (!cancelled) setTrends(pts);
      })
      .catch(() => !cancelled && setTrends([]));

    if (report.id !== EXAMPLE_SCAN_ID) {
      fetchOutreach(report.brand_name)
        .then((rows) => {
          // Scans auto-add cited sources as "discovered"; only a pitch is the user's own step.
          if (!cancelled) setHasOutreach(rows.some((r) => r.status === "pitched" || r.status === "featured"));
        })
        .catch(() => {});
      fetchSchedules()
        .then((list) => {
          if (!cancelled) {
            setHasSchedule(list.some((s) => s.brand_name.toLowerCase() === report.brand_name.toLowerCase()));
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [report]);

  const prevPoint = useMemo(() => {
    if (!report || trends.length < 2) return null;
    const idx = trends.findIndex((p) => p.scan_id === report.id);
    return (idx > 0 ? trends[idx - 1] : trends[trends.length - 2]) ?? null;
  }, [report, trends]);

  if (!report) return null;

  const visState = visibilityState(report);
  const visMeasured = visState === "measured";
  const readiness = report.technical_audit.readiness_score;
  const shownOverall = visMeasured ? report.overall_score : readiness;
  const overallDelta = prevPoint
    ? shownOverall - (visMeasured ? prevPoint.overall_score : prevPoint.readiness_score)
    : null;
  const readinessDelta = prevPoint ? readiness - prevPoint.readiness_score : null;

  const prompts = report.visibility.prompt_results;
  const mentionedCount = prompts.filter((p) => p.brand_mentioned).length;
  const shares = [...report.visibility.competitor_shares].sort(
    (a, b) => b.share_pct - a.share_pct || b.mentions - a.mentions,
  );
  const sovPosition = shares.findIndex((s) => s.is_target_brand) + 1;
  const mentionSpark = trends
    .filter((t) => t.visibility_score !== null && t.mode !== "demo")
    .map((t) => t.mention_rate_pct);

  const top3Wins = openActions.slice(0, 3);
  // Shared scale for the gain bars (same as the Action plan), so +25 draws longer than +17.
  const maxWinGain = Math.max(1, ...openActions.map((a) => actionGain(a, visMeasured)));
  const openKeysModal = () => setScanModalOpen(true, true);

  const winColumns: Array<DataTableColumn<ActionItem>> = [
    {
      key: "title",
      header: "Fix",
      render: (item) => (
        <span className="text-body font-medium text-ink">{item.title}</span>
      ),
    },
    {
      key: "effort",
      header: "Effort",
      width: "96px",
      render: (item) => (
        <span className="inline-flex min-h-[22px] items-center rounded-control bg-neutral-subtle px-2 py-0.5 text-caption text-ink-2">
          {item.effort}
        </span>
      ),
    },
    {
      key: "gain",
      header: "Gain",
      width: "120px",
      render: (item) => {
        const g = actionGain(item, visMeasured);
        return (
          <div className="flex items-center gap-2">
            <div className="w-12">
              <Meter value={g} max={maxWinGain} showLost={false} tone="accent" />
            </div>
            <span className="font-mono text-body-sm font-medium tabular-nums text-success-ink">
              +{g}
            </span>
          </div>
        );
      },
    },
    {
      key: "action",
      header: "",
      width: "76px",
      align: "right",
      render: (item) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openFixItem(item.category);
          }}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-control px-2 text-body-sm font-medium text-accent-ink hover:bg-neutral-subtle"
        >
          <span>Fix</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Overview"
        tooltip="Combined summary of site readiness and AI engine visibility."
      />

      {/* Single slim banner when visibility is simulated or not configured */}
      {!visMeasured && (
        <div className="flex min-h-[48px] flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-2">
          <div className="flex items-center gap-2.5 text-body-sm text-ink-2">
            <span className="flex items-center gap-1.5" aria-hidden>
              <EngineLogo engine="gemini" size={16} />
              <EngineLogo engine="perplexity" size={16} />
              <EngineLogo engine="openai" size={16} />
            </span>
            <span>
              {visState === "simulated"
                ? "Visibility is simulated — connect an engine to measure real answers."
                : "Connect an AI engine to measure real answers alongside site readiness."}
            </span>
          </div>
          <button
            type="button"
            onClick={openKeysModal}
            className="inline-flex min-h-[32px] items-center rounded-btn border border-line bg-canvas px-3 text-body-sm font-medium text-ink transition-colors hover:bg-neutral-subtle"
          >
            Connect engine
          </button>
        </div>
      )}

      {/* Row 1: Number strip (4 tiles when measured, 2 tiles when simulated/unconfigured) */}
      <section
        className={`grid gap-4 sm:gap-6 ${
          visMeasured ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2"
        }`}
        aria-label="Key metrics"
      >
        {/* Tile 1: Overall score when measured, or single Site readiness tile when simulated */}
        <div className="flex flex-col justify-between rounded-card border border-line bg-surface p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-caption text-muted">
              {visMeasured ? "Overall score" : "Site readiness"}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-3.5">
            {/* The ring repeats the number; on phones the two-up tile is too narrow for both. */}
            <div className="hidden sm:block">
              <OverallProgressRing score={shownOverall} />
            </div>
            <div>
              <div className="flex items-baseline gap-1">
                <span className="font-mono text-hero tabular-nums text-ink">
                  {shownOverall}
                </span>
                {!visMeasured && (
                  <span className="whitespace-nowrap font-sans text-body-sm text-muted">/ 100</span>
                )}
              </div>
              {!visMeasured && (
                <div className="mt-1 text-caption text-muted">
                  Overall uses readiness only
                </div>
              )}
              {overallDelta !== null && (
                <div className="mt-1 flex items-center gap-1 text-caption">
                  {overallDelta > 0 ? (
                    <span className="inline-flex items-center gap-0.5 font-mono tabular-nums text-success-ink">
                      <ArrowUp className="h-3 w-3" aria-hidden />+{overallDelta}
                    </span>
                  ) : overallDelta < 0 ? (
                    <span className="inline-flex items-center gap-0.5 font-mono tabular-nums text-error-ink">
                      <ArrowDown className="h-3 w-3" aria-hidden />
                      {overallDelta}
                    </span>
                  ) : (
                    <span className="text-muted">No change</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {visMeasured ? (
          <>
            <div className="flex flex-col justify-between rounded-card border border-line bg-surface p-5">
              <div className="text-caption text-muted">Site readiness</div>
              <div className="mt-2 space-y-2.5">
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-kpi tabular-nums text-ink">{readiness}</span>
                  <span className="whitespace-nowrap font-mono text-body-sm text-muted">/ 100</span>
                </div>
                <Meter value={readiness} max={100} />
              </div>
              {readinessDelta !== null && (
                <div className="mt-2 text-caption">
                  {readinessDelta > 0 ? (
                    <span className="font-mono tabular-nums text-success-ink">+{readinessDelta}</span>
                  ) : readinessDelta < 0 ? (
                    <span className="font-mono tabular-nums text-error-ink">{readinessDelta}</span>
                  ) : (
                    <span className="text-muted">No change</span>
                  )}
                </div>
              )}
            </div>

            <KpiTile
              label="Mentioned in"
              value={`${mentionedCount} of ${prompts.length}`}
              spark={mentionSpark}
              status={mentionedCount > 0 ? "success" : "error"}
            />

            <KpiTile
              label="Share-of-voice rank"
              value={sovPosition > 0 ? `#${sovPosition} of ${shares.length}` : "Not ranked"}
            />
          </>
        ) : (
          <div className="flex flex-col justify-between rounded-card border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption text-muted">Mentioned in</span>
              {visState === "simulated" && <StatusPill tone="simulated">Simulated</StatusPill>}
            </div>
            <div className="mt-2 font-sans text-kpi font-semibold tabular-nums text-ink">
              {visState === "simulated" ? `${mentionedCount} of ${prompts.length}` : "0 answers"}
            </div>
            <button
              type="button"
              onClick={() => setActiveWorkspace("constellation")}
              className="mt-2 inline-flex min-h-[32px] w-max items-center gap-1 text-body-sm font-medium text-accent-ink hover:underline"
            >
              <span>Inspect answers</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        )}
      </section>

      {/* Getting-started checklist (real user scans only, dismissible) */}
      {report.id !== EXAMPLE_SCAN_ID && !checklistDismissed && (
        <section className="rounded-card border border-line bg-surface p-4 sm:p-5" aria-label="Getting started checklist">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-body font-semibold text-ink">Getting started</h2>
              <p className="text-caption text-ink-2">
                Complete the 5-step loop to measure and improve how AI assistants recommend you.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setChecklistDismissed(true);
                try {
                  window.localStorage.setItem("aiseo.checklistDismissed", "1");
                } catch {
                  // Ignore storage restrictions.
                }
              }}
              aria-label="Dismiss getting started checklist"
              className="-mr-1.5 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-neutral-subtle hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          {(() => {
            const shippedAny = allActions.some((a) => a.done || a.status === "verified" || a.status === "improved");
            const verifiedAny = allActions.some((a) => a.status === "verified");
            const topCat = openActions[0]?.category ?? allActions[0]?.category ?? "crawlers";
            const items = [
              {
                label: "Read what AI says about you",
                done: readAnswers,
                onClick: () => setActiveWorkspace("constellation"),
              },
              {
                label: "Fix your top issue",
                done: shippedAny,
                onClick: () => openFixItem(topCat),
              },
              {
                label: "Verify the fix live",
                done: verifiedAny,
                onClick: () => openFixItem(topCat),
              },
              {
                label: "Pitch your first cited source",
                done: hasOutreach,
                onClick: () => setActiveWorkspace("outreach"),
              },
              {
                label: "Schedule a weekly re-scan",
                done: hasSchedule,
                onClick: () => setActiveWorkspace("trends"),
              },
            ];
            return (
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {items.map((step) => (
                  <button
                    key={step.label}
                    type="button"
                    onClick={step.onClick}
                    className={`flex items-start gap-2 rounded-btn border px-3 py-2.5 text-left text-caption transition-colors ${
                      step.done
                        ? "border-success/40 bg-success-subtle/30 text-ink-2"
                        : "border-line bg-canvas text-ink hover:border-accent/40"
                    }`}
                  >
                    {step.done ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success-ink" aria-hidden />
                    ) : (
                      <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                    )}
                    <span className={step.done ? "line-through text-muted" : "font-medium"}>
                      {step.label}
                    </span>
                  </button>
                ))}
              </div>
            );
          })()}
        </section>
      )}

      {/* Row 2a: Featured AI answer & Sources cited (§8.1) */}
      {prompts.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-12">
          {(() => {
            const excludedMostCompetitive = [...prompts]
              .filter((p) => !p.brand_mentioned)
              .sort((a, b) => b.mentioned_brands.length - a.mentioned_brands.length)[0];
            const featured = excludedMostCompetitive ?? prompts[0];
            const excerpt = (featured.raw_answer || "")
              .replace(/^\s*\[(?:GEMINI|PERPLEXITY|OPENAI)?\s*DEMO\]\s*/i, "")
              .replace(/\*\*|__/g, "")
              .trim()
              .slice(0, 180);
            const otherCompetitors = featured.mentioned_brands.filter(
              (b) => b.trim().toLowerCase() !== report.brand_name.trim().toLowerCase(),
            );
            return (
              <section className="flex flex-col justify-between rounded-card border border-line bg-surface p-5 lg:col-span-7">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-title-sm text-ink">What AI says about you</h2>
                    <div className="flex items-center gap-2">
                      {featured.mode === "demo" && <StatusPill tone="simulated">Simulated</StatusPill>}
                      <span className="inline-flex items-center gap-1.5 text-caption text-ink-2">
                        <EngineLogo engine={featured.engine} size={14} />
                        <span>{engineDisplayName(featured.engine)}</span>
                      </span>
                    </div>
                  </div>
                  <div className="text-body-sm font-medium text-ink">
                    &ldquo;{featured.prompt}&rdquo;
                  </div>
                  {excerpt && (
                    <p className="text-body-sm leading-relaxed text-ink-2">
                      {excerpt}
                      {featured.raw_answer && featured.raw_answer.length > 180 ? "…" : ""}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {featured.brand_mentioned ? (
                      <StatusPill tone="success">
                        {featured.brand_rank ? `Ranked #${featured.brand_rank}` : "Mentioned"}
                      </StatusPill>
                    ) : (
                      <StatusPill tone="error">You: not mentioned</StatusPill>
                    )}
                    {otherCompetitors.length > 0 && (
                      <span className="text-caption text-ink-2">
                        {otherCompetitors.length} competitor{otherCompetitors.length === 1 ? "" : "s"} named
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveWorkspace("constellation")}
                    className="inline-flex min-h-[32px] items-center gap-1 text-body-sm font-medium text-accent-ink hover:underline"
                  >
                    <span>See all {prompts.length} answers</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </div>
              </section>
            );
          })()}

          <section className="flex flex-col justify-between rounded-card border border-line bg-surface p-5 lg:col-span-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-title-sm text-ink">Where AI gets its sources</h2>
              </div>
              {report.visibility.top_citation_domains.length > 0 ? (
                <ul className="divide-y divide-line">
                  {report.visibility.top_citation_domains.slice(0, 4).map((src) => (
                    <li key={src.domain} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                      <span className="inline-flex min-w-0 items-center gap-2 text-body-sm text-ink">
                        <SiteIcon domain={src.domain} size={15} />
                        <span className="truncate font-mono text-[12px]">{src.domain}</span>
                      </span>
                      <span className="shrink-0 font-sans text-caption tabular-nums text-ink-2">
                        {src.count} {src.count === 1 ? "answer" : "answers"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body-sm text-ink-2">
                  Simulated previews don&apos;t list real web citations. Connect a live engine to discover which directories and articles AI relies on.
                </p>
              )}
            </div>

            <div className="mt-4 flex justify-end border-t border-line pt-3">
              <button
                type="button"
                onClick={() => setActiveWorkspace("outreach")}
                className="inline-flex min-h-[32px] items-center gap-1 text-body-sm font-medium text-accent-ink hover:underline"
              >
                <span>Open Outreach</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Row 2: Biggest wins + Share of voice (or single collapsed preview row when simulated) */}
      {visMeasured ? (
        <>
          <div className="grid items-start gap-6 lg:grid-cols-12">
            <section className="space-y-3 lg:col-span-8">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-title-sm text-ink">Biggest wins</h2>
                {openActions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveWorkspace("fixes")}
                    className="inline-flex min-h-[32px] items-center gap-1 text-body-sm font-medium text-accent-ink hover:underline"
                  >
                    <span>View all {openActions.length} in Action plan</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
              </div>

              <DataTable<ActionItem>
                rows={top3Wins}
                columns={winColumns}
                rowKey={(item) => item.category}
                loading={actionsLoading}
                onSelectRow={(item) => openFixItem(item.category)}
                enableKeyboardNav={false}
                emptyState={
                  actionsError ? (
                    <div className="rounded-card border border-error/30 bg-error-subtle p-5 text-body-sm text-error-ink">
                      Couldn&apos;t load the action plan: {actionsError}
                    </div>
                  ) : (
                    <div className="rounded-card border border-line bg-surface p-5 text-body-sm text-ink-2">
                      All technical readiness checks are passing.
                    </div>
                  )
                }
              />
            </section>

            <div className="lg:col-span-4">
              <ShareOfVoice report={report} />
            </div>
          </div>

          <PromptBrandGrid report={report} />
        </>
      ) : (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-title-sm text-ink">Biggest wins</h2>
            {openActions.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveWorkspace("fixes")}
                className="inline-flex min-h-[32px] items-center gap-1 text-body-sm font-medium text-accent-ink hover:underline"
              >
                <span>View all {openActions.length} in Action plan</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
          </div>

          <DataTable<ActionItem>
            rows={top3Wins}
            columns={winColumns}
            rowKey={(item) => item.category}
            loading={actionsLoading}
            onSelectRow={(item) => openFixItem(item.category)}
            enableKeyboardNav={false}
            emptyState={
              actionsError ? (
                <div className="rounded-card border border-error/30 bg-error-subtle p-5 text-body-sm text-error-ink">
                  Couldn&apos;t load the action plan: {actionsError}
                </div>
              ) : (
                <div className="rounded-card border border-line bg-surface p-5 text-body-sm text-ink-2">
                  All technical readiness checks are passing.
                </div>
              )
            }
          />
        </section>
      )}

      {/* Site readiness by area */}
      <ScoreBreakdown report={report} />
    </div>
  );
}
