"use client";

import { ChevronRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { AnswerDrawer } from "@/components/hud/AnswerDrawer";
import { Citation2DFallback } from "@/components/hud/Citation2DFallback";
import { PromptSimulatorBar } from "@/components/hud/PromptSimulatorBar";
import {
  DataTable,
  type DataTableColumn,
  EmptyState,
  EngineLogo,
  engineDisplayName,
  type KpiTileProps,
  PageHeader,
  Segmented,
  StatusPill,
} from "@/components/hud/ui";
import { SiteIcon } from "@/components/hud/ui/SiteIcon";
import { DynamicAnswerOrbit } from "@/components/three/DynamicScenes";
import { WebGLGuard } from "@/components/three/WebGLGuard";
import { visibilityState } from "@/lib/layers";
import { useAiseoStore, type EngineFilter } from "@/store/useAiseoStore";
import type { GraphPayload, PromptProbeResult, ScanReport } from "@/types/aiseo";

type MentionFilter = "all" | "mentioned" | "absent";
type ViewMode = "grid" | "table" | "orbit";

interface AnswerRow {
  id: string;
  index: number;
  probe: PromptProbeResult;
}

export function AnswersView({
  report,
  graph,
}: {
  report: ScanReport;
  graph: GraphPayload;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const renderDimension = useAiseoStore((s) => s.renderDimension);
  const setRenderDimension = useAiseoStore((s) => s.setRenderDimension);
  const engineFilter = useAiseoStore((s) => s.engineFilter);
  const setEngineFilter = useAiseoStore((s) => s.setEngineFilter);
  const triggerCameraPreset = useAiseoStore((s) => s.triggerCameraPreset);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);

  const [mentionFilter, setMentionFilter] = useState<MentionFilter>("all");
  const [twoDMode, setTwoDMode] = useState<"grid" | "table">("grid");
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  const itemParam = searchParams.get("item");
  useEffect(() => {
    if (itemParam && itemParam.startsWith("probe-")) {
      setSelectedRowId(itemParam);
    }
  }, [itemParam]);

  const setSelectedWithUrl = (id: string | null) => {
    setSelectedRowId(id);
    const params = new URLSearchParams(window.location.search);
    if (id) params.set("item", id);
    else params.delete("item");
    router.replace(`/workspace?${params.toString()}`, { scroll: false });
  };

  const visState = visibilityState(report);
  const isUnconfigured = visState === "unconfigured";
  const isSimulated = visState === "simulated";
  const allProbes = report.visibility.prompt_results;

  // Row ids come from each answer's position in the full list, before any filtering,
  // so the same id always means the same answer (drawer lookup, ?item= links).
  const indexedProbes: AnswerRow[] = useMemo(
    () => allProbes.map((probe, idx) => ({ id: `probe-${idx}`, index: idx, probe })),
    [allProbes],
  );

  const byEngine = useMemo(
    () => indexedProbes.filter((r) => engineFilter === "all" || r.probe.engine === engineFilter),
    [indexedProbes, engineFilter],
  );

  const mentionedCount = byEngine.filter((r) => r.probe.brand_mentioned).length;
  const absentCount = byEngine.length - mentionedCount;

  const rows: AnswerRow[] = useMemo(
    () =>
      byEngine.filter((r) =>
        mentionFilter === "all"
          ? true
          : mentionFilter === "mentioned"
            ? r.probe.brand_mentioned
            : !r.probe.brand_mentioned,
      ),
    [byEngine, mentionFilter],
  );

  const selectedProbe = useMemo(
    () => (selectedRowId ? indexedProbes.find((r) => r.id === selectedRowId)?.probe ?? null : null),
    [indexedProbes, selectedRowId],
  );

  const kpis: KpiTileProps[] = useMemo(() => {
    if (isUnconfigured) {
      const openKeys = () => setScanModalOpen(true, true);
      return [
        { label: "Mentioned in", empty: { message: "Not measured", ctaLabel: "Connect engine", onCta: openKeys } },
        { label: "Average rank", empty: { message: "Not measured", ctaLabel: "Connect engine", onCta: openKeys } },
        { label: "Top competitor", empty: { message: "Not measured", ctaLabel: "Connect engine", onCta: openKeys } },
        { label: "Sources cited", empty: { message: "Not measured", ctaLabel: "Connect engine", onCta: openKeys } },
      ];
    }

    const totalMentioned = allProbes.filter((p) => p.brand_mentioned).length;
    const ranks = allProbes.map((p) => p.brand_rank).filter((r): r is number => typeof r === "number");
    const avgVal = ranks.length ? ranks.reduce((a, b) => a + b, 0) / ranks.length : null;
    const avgRank = avgVal === null ? null : Number.isInteger(avgVal) ? String(avgVal) : avgVal.toFixed(1);
    const isPlaceholderComp = (name: string) => /^competitor\s+[a-z0-9]$/i.test(name.trim());
    const topComp = [...report.visibility.competitor_shares]
      .filter((s) => !s.is_target_brand && !isPlaceholderComp(s.name))
      .sort((a, b) => b.mentions - a.mentions)[0];
    const citedCount = new Set(
      allProbes.flatMap((p) => p.cited_sources.map((s) => s.url)).filter(Boolean),
    ).size;

    return [
      {
        label: "Mentioned in",
        value: `${totalMentioned} of ${allProbes.length}`,
        status: isSimulated ? undefined : totalMentioned > 0 ? "success" : "error",
      },
      {
        label: "Average rank",
        value: avgRank ? `#${avgRank}` : "None",
      },
      topComp
        ? {
            label: "Top competitor",
            value: topComp.name,
            sublabel: `${topComp.mentions} mention${topComp.mentions === 1 ? "" : "s"}`,
          }
        : {
            label: "Top competitor",
            empty: {
              message: "No competitors set",
              ctaLabel: "Add competitors",
              onCta: () => setScanModalOpen(true),
            },
          },
      {
        label: "Sources cited",
        value: citedCount,
      },
    ];
  }, [allProbes, isSimulated, isUnconfigured, report.visibility.competitor_shares, setScanModalOpen]);

  const columns: Array<DataTableColumn<AnswerRow>> = [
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
      width: "110px",
      render: (r) => (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-body-sm text-ink-2">
          <EngineLogo engine={r.probe.engine} size={15} />
          <span>{engineDisplayName(r.probe.engine)}</span>
        </span>
      ),
    },
    {
      key: "you",
      header: "You",
      width: "150px",
      render: (r) => {
        if (r.probe.error) return <StatusPill tone="warning">Failed</StatusPill>;
        if (!r.probe.brand_mentioned) return <StatusPill tone="error">Not mentioned</StatusPill>;
        return (
          <StatusPill tone="success">
            {r.probe.brand_rank ? `#${r.probe.brand_rank}` : "Mentioned"}
          </StatusPill>
        );
      },
    },
    {
      key: "competitors",
      header: "Recommended instead",
      render: (r) => {
        const others = r.probe.mentioned_brands.filter(
          (b) => b.trim().toLowerCase() !== report.brand_name.trim().toLowerCase(),
        );
        if (others.length === 0) return <span className="text-body-sm text-muted">None</span>;
        const shown = others.slice(0, 2);
        const extra = others.length - shown.length;
        return (
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            {shown.map((name) => (
              <span
                key={name}
                className="inline-flex items-center gap-1.5 rounded-control bg-neutral-subtle px-2 py-0.5 text-caption text-ink-2"
              >
                <span className="max-w-[100px] truncate">{name}</span>
              </span>
            ))}
            {extra > 0 && <span className="text-caption text-muted">+{extra}</span>}
          </div>
        );
      },
    },
    {
      key: "sources",
      header: "Sources",
      width: "110px",
      render: (r) => {
        const sources = r.probe.cited_sources;
        if (sources.length === 0) return <span className="text-body-sm text-muted">0</span>;
        return (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="flex -space-x-1">
              {sources.slice(0, 3).map((s, idx) => (
                <SiteIcon key={`${s.url}-${idx}`} domain={s.domain} size={16} className="ring-1 ring-surface" />
              ))}
            </span>
            <span className="font-mono text-body-sm tabular-nums text-ink-2">
              {sources.length}
            </span>
          </span>
        );
      },
    },
    {
      key: "open",
      header: "",
      width: "36px",
      align: "right",
      render: () => <ChevronRight className="ml-auto h-4 w-4 text-muted" aria-hidden />,
    },
  ];

  const availableEngines = report.visibility.engines_used.filter(
    (e): e is Exclude<EngineFilter, "all"> => e === "gemini" || e === "perplexity" || e === "openai",
  );
  const gridEngines: Array<Exclude<EngineFilter, "all">> = useMemo(() => {
    if (engineFilter !== "all") return [engineFilter];
    return availableEngines.length > 0 ? availableEngines : ["gemini"];
  }, [availableEngines, engineFilter]);

  const gridQuestions = useMemo(() => {
    const byPrompt = new Map<string, Partial<Record<Exclude<EngineFilter, "all">, AnswerRow>>>();
    for (const r of rows) {
      const key = r.probe.prompt.trim();
      const entry = byPrompt.get(key) ?? {};
      entry[r.probe.engine as Exclude<EngineFilter, "all">] = r;
      byPrompt.set(key, entry);
    }
    return Array.from(byPrompt.entries()).map(([prompt, cells]) => ({ prompt, cells }));
  }, [rows]);

  const viewMode: ViewMode = renderDimension === "3d" ? "orbit" : twoDMode;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="AI answers"
        badge={
          isSimulated ? (
            <StatusPill
              tone="simulated"
              title="Simulated answers preview what AI engines look for when no live API key is connected. Add a Gemini, Perplexity, or OpenAI key in Scan settings for measured results."
            >
              Simulated
            </StatusPill>
          ) : undefined
        }
        tooltip="Buyer questions probed across configured AI search engines."
        kpis={kpis}
      />

      {/* Toolbar (one row) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Segmented<MentionFilter>
            ariaLabel="Filter by brand mention"
            value={mentionFilter}
            onChange={setMentionFilter}
            options={[
              { id: "all", label: "All", count: byEngine.length },
              { id: "mentioned", label: "Mentioned", count: mentionedCount },
              { id: "absent", label: "Not mentioned", count: absentCount },
            ]}
          />

          {availableEngines.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by engine">
              <button
                type="button"
                onClick={() => setEngineFilter("all")}
                className={`inline-flex min-h-[32px] items-center rounded-btn border px-2.5 text-body-sm transition-colors ${
                  engineFilter === "all"
                    ? "border-accent bg-neutral-subtle font-medium text-ink"
                    : "border-line bg-surface text-ink-2 hover:text-ink"
                }`}
              >
                All engines
              </button>
              {availableEngines.map((eng) => {
                const active = engineFilter === eng;
                return (
                  <button
                    key={eng}
                    type="button"
                    onClick={() => setEngineFilter(eng)}
                    className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-btn border px-2.5 text-body-sm transition-colors ${
                      active
                        ? "border-accent bg-neutral-subtle font-medium text-ink"
                        : "border-line bg-surface text-ink-2 hover:text-ink"
                    }`}
                  >
                    <EngineLogo engine={eng} size={14} />
                    <span>{engineDisplayName(eng)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <Segmented<ViewMode>
          ariaLabel="Answers view mode"
          value={viewMode}
          onChange={(mode) => {
            if (mode === "orbit") {
              setRenderDimension("3d");
            } else {
              setTwoDMode(mode);
              setRenderDimension("2d");
            }
          }}
          options={[
            { id: "grid", label: "Grid" },
            { id: "table", label: "Table" },
            { id: "orbit", label: "Orbit" },
          ]}
        />
      </div>

      {isUnconfigured ? (
        <EmptyState
          title="No AI answers yet"
          body="Connect Gemini, Perplexity, or OpenAI to probe buyer questions."
          ctaLabel="Connect engine"
          onCta={() => setScanModalOpen(true, true)}
          showEngines
        />
      ) : viewMode === "orbit" ? (
        <div className="relative h-[560px] overflow-hidden rounded-card border border-line bg-surface">
          <WebGLGuard fallback={<Citation2DFallback report={report} graph={graph} />}>
            <DynamicAnswerOrbit report={report} />
          </WebGLGuard>

          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-end justify-between gap-2 sm:inset-x-4 sm:bottom-4 sm:gap-3">
            <div className="pointer-events-auto flex items-center gap-1 rounded-btn border border-line bg-surface/95 p-1 shadow-quiet backdrop-blur-md">
              {(["iso", "top", "reset"] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => triggerCameraPreset(preset)}
                  className="min-h-[32px] rounded-control px-2.5 py-1 text-caption capitalize text-ink-2 transition-colors hover:bg-neutral-subtle hover:text-ink"
                >
                  {preset}
                </button>
              ))}
            </div>

            <PromptSimulatorBar />
          </div>
        </div>
      ) : viewMode === "grid" ? (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          {gridQuestions.length === 0 ? (
            <div className="p-6 text-center text-body-sm text-ink-2">
              No buyer questions matched this filter.
            </div>
          ) : (
            <table className="w-full min-w-[520px] border-collapse text-left">
              <thead className="border-b border-line bg-subtle/60">
                <tr>
                  <th className="px-4 py-2.5 text-caption font-medium text-ink-2">Question</th>
                  {gridEngines.map((eng) => {
                    const engSimulated = rows.some((r) => r.probe.engine === eng && r.probe.mode === "demo");
                    return (
                      <th key={eng} className="w-40 px-4 py-2.5 text-caption font-medium text-ink-2">
                        <span className="inline-flex items-center gap-1.5">
                          <EngineLogo engine={eng} size={14} />
                          <span>{engineDisplayName(eng)}</span>
                          {engSimulated && (
                            <span className="rounded-full bg-warning-subtle px-1.5 py-0.5 text-[10px] text-warning-ink">
                              Sim
                            </span>
                          )}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {gridQuestions.map(({ prompt, cells }) => (
                  <tr key={prompt} className="hover:bg-subtle/30">
                    <td className="px-4 py-3 text-body font-medium text-ink" title={prompt}>
                      <div className="line-clamp-2">{prompt}</div>
                    </td>
                    {gridEngines.map((eng) => {
                      const cell = cells[eng];
                      if (!cell) {
                        return (
                          <td key={eng} className="px-4 py-3 text-caption text-muted">
                            —
                          </td>
                        );
                      }
                      const p = cell.probe;
                      return (
                        <td key={eng} className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedWithUrl(cell.id)}
                            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-control border px-2.5 py-1 text-caption font-medium transition-colors ${
                              p.error
                                ? "border-warning/40 bg-warning-subtle/40 text-warning-ink hover:bg-warning-subtle"
                                : p.brand_mentioned
                                  ? "border-success/40 bg-success-subtle/40 text-success-ink hover:bg-success-subtle"
                                  : "border-line bg-canvas text-ink-2 hover:bg-neutral-subtle hover:text-ink"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                p.error ? "bg-warning" : p.brand_mentioned ? "bg-success" : "bg-muted"
                              }`}
                              aria-hidden
                            />
                            <span className="tabular-nums">
                              {p.error
                                ? "Failed"
                                : p.brand_mentioned
                                  ? p.brand_rank
                                    ? `#${p.brand_rank}`
                                    : "Mentioned"
                                  : "Not mentioned"}
                            </span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <DataTable<AnswerRow>
          rows={rows}
          columns={columns}
          rowKey={(r) => r.id}
          selectedKey={selectedRowId}
          onSelectRow={(r) => setSelectedWithUrl(r.id)}
        />
      )}

      <AnswerDrawer
        probe={selectedProbe}
        brandName={report.brand_name}
        brandUrl={report.url}
        extraCompetitors={report.competitors}
        onClose={() => setSelectedWithUrl(null)}
      />
    </div>
  );
}
