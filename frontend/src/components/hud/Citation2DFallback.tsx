"use client";

import { ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";

import { AnswerDrawer } from "@/components/hud/AnswerDrawer";
import {
  DataTable,
  type DataTableColumn,
  EngineLogo,
  engineDisplayName,
  Segmented,
  StatusPill,
} from "@/components/hud/ui";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { GraphPayload, PromptProbeResult, ScanReport } from "@/types/aiseo";

type AnswerFilter = "all" | "mentioned" | "absent";

interface FallbackRow {
  id: string;
  probe: PromptProbeResult;
}

/** 2D fallback shown when WebGL is unavailable inside the Orbit view: uses DataTable + AnswerDrawer. */
export function Citation2DFallback({
  report,
}: {
  report: ScanReport;
  graph: GraphPayload;
}) {
  const engineFilter = useAiseoStore((s) => s.engineFilter);
  const [filter, setFilter] = useState<AnswerFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const indexed = useMemo(
    () =>
      report.visibility.prompt_results
        .map((probe, idx) => ({ id: `probe-${idx}`, probe }))
        .filter((r) => engineFilter === "all" || r.probe.engine === engineFilter),
    [engineFilter, report.visibility.prompt_results],
  );

  const mentionedCount = indexed.filter((r) => r.probe.brand_mentioned).length;
  const rows = useMemo(
    () =>
      indexed.filter((r) =>
        filter === "all"
          ? true
          : filter === "mentioned"
            ? r.probe.brand_mentioned
            : !r.probe.brand_mentioned,
      ),
    [filter, indexed],
  );
  const selectedProbe = useMemo(
    () => (selectedId ? indexed.find((r) => r.id === selectedId)?.probe ?? null : null),
    [indexed, selectedId],
  );

  const columns: Array<DataTableColumn<FallbackRow>> = [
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
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-body-sm text-ink-2">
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
        r.probe.error ? (
          <StatusPill tone="warning">Failed</StatusPill>
        ) : !r.probe.brand_mentioned ? (
          <StatusPill tone="error">Not mentioned</StatusPill>
        ) : (
          <StatusPill tone="success">
            {r.probe.brand_rank ? `#${r.probe.brand_rank}` : "Mentioned"}
          </StatusPill>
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

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-5">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-body-sm text-ink-2">
            WebGL unavailable — showing <strong className="font-semibold tabular-nums text-ink">{mentionedCount} of {indexed.length}</strong> answers in 2D.
          </p>
          <Segmented<AnswerFilter>
            ariaLabel="Filter fallback answers"
            value={filter}
            onChange={setFilter}
            options={[
              { id: "all", label: "All", count: indexed.length },
              { id: "mentioned", label: "Mentioned", count: mentionedCount },
              { id: "absent", label: "Not mentioned", count: indexed.length - mentionedCount },
            ]}
          />
        </div>

        <DataTable<FallbackRow>
          rows={rows}
          columns={columns}
          rowKey={(r) => r.id}
          selectedKey={selectedId}
          onSelectRow={(r) => setSelectedId(r.id)}
        />
      </div>

      <AnswerDrawer
        probe={selectedProbe}
        brandName={report.brand_name}
        brandUrl={report.url}
        extraCompetitors={report.competitors}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}
