"use client";

import { ArrowRight, Check, ChevronRight, Loader2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { AnswerDrawer } from "@/components/hud/AnswerDrawer";
import {
  DataTable,
  type DataTableColumn,
  EngineLogo,
  engineDisplayName,
  type KpiTileProps,
  Meter,
  PageHeader,
  SkeletonTableRows,
  StatusPill,
} from "@/components/hud/ui";
import { useScan } from "@/hooks/useScan";
import { RepeatCount } from "@/lib/answerText";
import { LAYER_META, LAYER_ORDER, layerScore, severity, visibilityState } from "@/lib/layers";
import { useAiseoStore, type ScanStep } from "@/store/useAiseoStore";
import type { PromptProbeResult } from "@/types/aiseo";

const STEPS: Array<{ id: ScanStep; label: string }> = [
  { id: "audit", label: "Site audit" },
  { id: "visibility", label: "AI engines" },
  { id: "fixes", label: "Action plan" },
  { id: "done", label: "Complete" },
];

function useElapsedSeconds(startedAt: number | null, running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);
  return startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
}

function StepTracker({ current, failed }: { current: ScanStep | null; failed: boolean }) {
  const currentIdx = STEPS.findIndex((s) => s.id === current);
  return (
    <ol className="flex flex-wrap items-center gap-x-3 gap-y-2" aria-label="Scan progress">
      {STEPS.map((step, idx) => {
        const done = idx < currentIdx || current === "done";
        const active = idx === currentIdx && current !== "done";
        return (
          <li key={step.id} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full border text-caption ${
                done
                  ? "border-success bg-success-subtle text-success-ink"
                  : active
                    ? failed
                      ? "border-error text-error-ink"
                      : "border-accent text-accent-ink"
                    : "border-line text-muted"
              }`}
            >
              {done ? (
                <Check className="h-3.5 w-3.5" aria-hidden />
              ) : active && !failed ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                idx + 1
              )}
            </span>
            <span
              className={`text-body-sm ${done || active ? "font-medium text-ink" : "text-muted"}`}
              aria-current={active ? "step" : undefined}
            >
              {step.label}
            </span>
            {idx < STEPS.length - 1 && <span className="h-px w-5 bg-line" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

interface ProbeRow {
  id: string;
  probe: PromptProbeResult;
}

export function LiveScanView() {
  const scanTarget = useAiseoStore((s) => s.scanTarget);
  const scanStep = useAiseoStore((s) => s.scanStep);
  const statusText = useAiseoStore((s) => s.scanStatusText);
  const isScanning = useAiseoStore((s) => s.isScanning);
  const scanError = useAiseoStore((s) => s.scanError);
  const startedAt = useAiseoStore((s) => s.scanStartedAt);
  const liveAudit = useAiseoStore((s) => s.liveAudit);
  const liveProbes = useAiseoStore((s) => s.liveProbes);
  const plannedProbes = useAiseoStore((s) => s.plannedProbes);
  const scanTotalPrompts = useAiseoStore((s) => s.scanTotalPrompts);
  const scanResult = useAiseoStore((s) => s.scanResult);
  const closeLiveScan = useAiseoStore((s) => s.closeLiveScan);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const { cancelScan } = useScan();
  const elapsed = useElapsedSeconds(startedAt, isScanning);

  const [selectedProbe, setSelectedProbe] = useState<PromptProbeResult | null>(null);

  const completedProbes = useMemo(
    () =>
      Object.keys(liveProbes)
        .map(Number)
        .sort((a, b) => a - b)
        .map((k) => liveProbes[k]),
    [liveProbes],
  );

  if (!scanTarget) return null;

  const isDone = scanStep === "done" && Boolean(scanResult);
  const visState = scanResult
    ? visibilityState(scanResult)
    : completedProbes.every((p) => p.mode === "demo")
      ? "simulated"
      : "measured";
  const isSimulated = visState === "simulated";
  const probesForSummary = scanResult ? scanResult.visibility.prompt_results : completedProbes;
  const measured = probesForSummary.filter(p => p.mode !== "demo" && !p.error);
  const mentionedCount = measured.filter((p) => p.brand_mentioned).length;
  const readiness = scanResult
    ? scanResult.technical_audit.readiness_score
    : liveAudit?.readiness_score ?? null;

  const kpis: KpiTileProps[] = isDone && scanResult
    ? visState !== "measured"
      ? [
          {
            label: "Site readiness",
            value: scanResult.technical_audit.readiness_score,
            suffix: "/100",
            sublabel: "Based on your website",
          },
          {
            label: "AI visibility",
            value: "Not measured",
            sublabel: isSimulated ? "Sample answers only" : "No successful answers",
          },
        ]
      : [
          {
            label: "Overall score",
            value: scanResult.overall_score,
            suffix: "/100",
          },
          {
            label: "Site readiness",
            value: scanResult.technical_audit.readiness_score,
            suffix: "/100",
          },
          {
            label: "Mentioned in",
            value: `${mentionedCount} of ${measured.length}`,
            status: mentionedCount > 0 ? "success" : "error",
          },
        ]
    : [];

  const answerRows: ProbeRow[] = probesForSummary.slice(0, 3).map((probe, idx) => ({
    id: `live-probe-${idx}`,
    probe,
  }));

  const answerColumns: Array<DataTableColumn<ProbeRow>> = [
    {
      key: "question",
      header: "Question",
      render: (r) => (
        <div className="min-w-0 truncate text-body font-medium text-ink" title={r.probe.prompt}>
          {r.probe.prompt}
        </div>
      ),
    },
    {
      key: "engine",
      header: "Engine",
      width: "120px",
      render: (r) => (
        <span className="inline-flex items-center gap-1.5 text-body-sm text-ink-2">
          <EngineLogo engine={r.probe.engine} size={15} />
          <span>{engineDisplayName(r.probe.engine)}</span>
        </span>
      ),
    },
    {
      key: "you",
      header: "You",
      width: "140px",
      render: (r) =>
        r.probe.mode === "demo" ? <StatusPill tone="simulated">Simulated</StatusPill> : r.probe.error ? (
          <StatusPill tone="warning">Failed</StatusPill>
        ) : (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {r.probe.brand_mentioned ? (
              <StatusPill tone="success">{r.probe.brand_rank ? `#${r.probe.brand_rank}` : "Mentioned"}</StatusPill>
            ) : (
              <StatusPill tone="error">Not mentioned</StatusPill>
            )}
            <RepeatCount probe={r.probe} compact />
          </span>
        ),
    },
    {
      key: "open",
      header: "",
      width: "36px",
      align: "right",
      render: () => <ChevronRight className="ml-auto h-4 w-4 text-muted" aria-hidden />,
    },
  ];

  const openOverview = () => {
    closeLiveScan();
    setActiveWorkspace("overview");
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title={isDone ? "Scan complete" : `Scanning ${scanTarget.brandName}`}
        tooltip={scanTarget.url}
        kpis={kpis}
        actions={
          isDone ? (
            <button
              type="button"
              onClick={openOverview}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-btn bg-accent-solid px-4 py-2 text-body-sm font-medium text-white transition-colors hover:bg-accent-hover dark:text-accent-fg"
            >
              <span>Open overview</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : isScanning ? (
            <button
              type="button"
              onClick={cancelScan}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-btn border border-line bg-surface px-3 py-1.5 text-body-sm font-medium text-ink-2 hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
              <span>Cancel ({elapsed}s)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={closeLiveScan}
              className="inline-flex min-h-[32px] items-center rounded-btn border border-line bg-surface px-3 py-1.5 text-body-sm font-medium text-ink"
            >
              Back
            </button>
          )
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3">
        <div className="min-w-0 font-mono text-body-sm text-ink-2 truncate">{scanTarget.url}</div>
        <StepTracker current={scanStep} failed={Boolean(scanError)} />
      </div>

      {isScanning && statusText && (
        <p className="text-body-sm text-ink-2" role="status" aria-live="polite">
          {statusText}
        </p>
      )}

      {scanError && (
        <div className="rounded-card border border-error/30 bg-error-subtle p-4 text-body-sm text-error-ink" role="alert">
          Scan failed: {scanError}
        </div>
      )}

      {/* Readiness rows from LAYER_META */}
      <section className="space-y-3">
        <h2 className="text-title-sm text-ink">Site readiness</h2>
        {!liveAudit ? (
          <SkeletonTableRows rows={5} />
        ) : (
          <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {LAYER_ORDER.map((cat) => {
              const meta = LAYER_META[cat];
              const Icon = meta.icon;
              const sc = layerScore(liveAudit, cat);
              const sev = severity(sc.earned, sc.max);
              return (
                <div
                  key={cat}
                  className="grid min-h-[48px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 sm:grid-cols-[auto_minmax(0,1fr)_160px_auto]"
                >
                  <Icon className="h-4 w-4 text-muted" aria-hidden />
                  <div className="min-w-0">
                    <div className="truncate text-body font-medium text-ink">{meta.name}</div>
                    <div className="truncate text-caption text-ink-2">{sc.summary}</div>
                  </div>
                  <div className="hidden sm:block">
                    <Meter value={sc.earned} max={sc.max} showLost />
                  </div>
                  <StatusPill tone={sev}>
                    <span className="font-mono tabular-nums">
                      {sc.earned}/{sc.max}
                    </span>
                  </StatusPill>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* First 3 answers */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-title-sm text-ink">
            AI answers{" "}
            <span className="font-sans font-normal tabular-nums text-ink-2">
              ({completedProbes.length} of {scanTotalPrompts || plannedProbes.length || "…"})
            </span>
          </h2>
          {isSimulated && (
            <StatusPill
              tone="simulated"
              title="Simulated answers preview what AI engines look for. Connect an API key in Scan settings for live answers."
            >
              Simulated
            </StatusPill>
          )}
        </div>

        {answerRows.length === 0 ? (
          <SkeletonTableRows rows={3} />
        ) : (
          <DataTable<ProbeRow>
            rows={answerRows}
            columns={answerColumns}
            rowKey={(r) => r.id}
            onSelectRow={(r) => setSelectedProbe(r.probe)}
          />
        )}
      </section>

      <AnswerDrawer
        probe={selectedProbe}
        brandName={scanTarget.brandName}
        brandUrl={scanTarget.url}
        extraCompetitors={scanTarget.competitors}
        onClose={() => setSelectedProbe(null)}
      />
    </div>
  );
}
