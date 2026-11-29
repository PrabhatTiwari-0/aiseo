"use client";

import { ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { GraphPayload, ScanReport } from "@/types/aiseo";

export function Citation2DFallback({
  report,
  graph,
}: {
  report: ScanReport;
  graph: GraphPayload;
}) {
  const setSelectedNodeId = useAiseoStore((s) => s.setSelectedNodeId);
  const selectedNodeId = useAiseoStore((s) => s.selectedNodeId);

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-ink">
          Visibility &amp; Citation Matrix (2D Accessible View)
        </h2>
        <p className="text-xs text-ink-2">
          Click any prompt row to inspect full AI responses in the side drawer.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-[10px] border border-line bg-surface p-4">
          <h3 className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted">
            Probed Prompts ({report.visibility.prompt_results.length})
          </h3>
          <div className="space-y-2">
            {report.visibility.prompt_results.map((probe, idx) => {
              const nodeId = `prompt:${probe.engine}:${idx}`;
              const selected = selectedNodeId === nodeId;
              return (
                <button
                  key={`${probe.engine}-${probe.prompt}-${idx}`}
                  type="button"
                  onClick={() => setSelectedNodeId(nodeId)}
                  className={`w-full rounded-[8px] border p-3 text-left transition-colors ${
                    selected
                      ? "border-accent bg-accent/10"
                      : "border-line bg-canvas hover:border-accent/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-ink">
                      <span className="mr-1.5 font-mono text-[10px] uppercase text-muted">
                        [{probe.engine}]
                      </span>
                      {probe.prompt}
                    </span>
                    <Badge tone={probe.brand_mentioned ? "success" : "error"} mono>
                      {probe.brand_mentioned ? `#${probe.brand_rank ?? "?"}` : "Absent"}
                    </Badge>
                  </div>
                  <div className="mt-1.5 text-[11px] text-ink-2">
                    {probe.accuracy_notes || `Brands: ${probe.mentioned_brands.join(", ") || "None"}`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-[10px] border border-line bg-surface p-4">
          <h3 className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted">
            Top Cited Sources ({graph.nodes.filter((n) => n.kind === "domain").length} domains)
          </h3>
          <div className="space-y-2">
            {report.visibility.top_citation_urls.map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-[8px] border border-line bg-canvas p-2.5 text-xs hover:border-accent"
              >
                <div className="min-w-0">
                  <div className="font-mono text-[11px] text-accent">{src.domain}</div>
                  <div className="truncate text-ink">{src.title || src.url}</div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
