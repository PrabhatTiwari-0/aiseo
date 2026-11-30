"use client";

import { Check, ExternalLink, Plus, Sparkles, X } from "lucide-react";
import { useState } from "react";

import { AnswerCard } from "@/components/hud/AnswerCard";
import { Badge } from "@/components/ui/Badge";
import { createOutreach } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { GraphNode, ScanReport } from "@/types/aiseo";

function BrandInspector({ report }: { report: ScanReport }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-[8px] border border-line bg-canvas p-3">
          <div className="text-[11px] text-muted">Overall AISEO</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
            {report.overall_score}/100
          </div>
        </div>
        <div className="rounded-[8px] border border-line bg-canvas p-3">
          <div className="text-[11px] text-muted">Mention Rate</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-accent">
            {report.visibility.mention_rate_pct}%
          </div>
        </div>
      </div>

      {report.visibility.engine_breakdown.length > 0 && (
        <div>
          <h4 className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted">
            Engine Parity
          </h4>
          <div className="space-y-1.5">
            {report.visibility.engine_breakdown.map((eb) => (
              <div
                key={eb.engine}
                className="flex items-center justify-between rounded-[6px] border border-line bg-canvas px-2.5 py-1.5 text-xs"
              >
                <span className="font-mono uppercase text-ink-2">{eb.engine}</span>
                <span className="font-mono text-ink">
                  {eb.visibility_score}/100 ({eb.mention_rate_pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <h4 className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted">
          Share of Voice
        </h4>
        <div className="space-y-2.5">
          {report.visibility.competitor_shares.map((share) => (
            <div key={share.name}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className={share.is_target_brand ? "font-semibold text-accent" : "text-ink"}>
                  {share.name}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-ink-2">
                  {share.mentions} · {share.share_pct}%
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-subtle">
                <div
                  className={`h-full rounded-full ${
                    share.is_target_brand ? "bg-accent" : "bg-muted"
                  }`}
                  style={{ width: `${Math.max(4, share.share_pct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PromptInspector({ node }: { node: GraphNode }) {
  const meta = node.metadata;
  const mentioned = Boolean(meta.brand_mentioned);
  const rank = meta.brand_rank as number | null | undefined;
  const sentiment = String(meta.sentiment ?? "absent");
  const engine = String(meta.engine ?? "gemini");
  const cached = Boolean(meta.cached);
  const notes = String(meta.accuracy_notes ?? "");
  const rawAnswer = String(meta.raw_answer ?? "");
  const brands = (meta.mentioned_brands as string[] | undefined) ?? [];

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="neutral" mono>{engine}</Badge>
        <Badge tone={mentioned ? "success" : "error"} mono>
          {mentioned ? `Rank #${rank ?? "?"} · ${sentiment}` : "Brand Absent"}
        </Badge>
        {cached && <Badge tone="accent" mono>CACHED</Badge>}
      </div>

      {notes && (
        <div className="rounded-[8px] border border-line bg-canvas p-2.5 text-ink-2">
          <span className="font-semibold text-ink">Diagnosis: </span>
          {notes}
        </div>
      )}

      {brands.length > 0 && (
        <div>
          <div className="mb-1 text-[11px] font-medium text-muted">Brands Ranked in Answer</div>
          <div className="flex flex-wrap gap-1.5">
            {brands.map((b, idx) => (
              <span
                key={b}
                className="rounded-[6px] border border-line bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink"
              >
                #{idx + 1} {b}
              </span>
            ))}
          </div>
        </div>
      )}

      {rawAnswer && (
        <div>
          <div className="mb-1 text-[11px] font-medium text-muted">AI Engine Response</div>
          <p className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-[8px] border border-line bg-canvas p-2.5 leading-relaxed text-ink-2">
            {rawAnswer}
          </p>
        </div>
      )}
    </div>
  );
}

function DomainInspector({ node, brandName }: { node: GraphNode; brandName: string }) {
  const urls = (node.metadata.urls as Array<{ title: string; url: string }> | undefined) ?? [];
  const count = Number(node.metadata.citation_count ?? urls.length);
  const [trackedUrls, setTrackedUrls] = useState<Record<string, boolean>>({});
  const [trackError, setTrackError] = useState<string | null>(null);

  const trackUrl = async (item: { title: string; url: string }) => {
    setTrackError(null);
    try {
      await createOutreach({
        brand_name: brandName,
        url: item.url,
        title: item.title,
        status: "discovered",
      });
      setTrackedUrls((prev) => ({ ...prev, [item.url]: true }));
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : "Could not save outreach target.");
    }
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="rounded-[8px] border border-warning/30 bg-warning/10 p-2.5 text-ink">
        Cited <strong>{count}</strong> time(s) across probed buyer prompts. Prioritize outreach or profile updates on these URLs.
      </div>
      {trackError && (
        <div className="rounded-[8px] border border-error/30 bg-error/10 p-2 text-[11px] text-error">
          {trackError}
        </div>
      )}

      <div className="space-y-2">
        {urls.map((item) => (
          <div key={item.url} className="space-y-2 rounded-[8px] border border-line bg-canvas p-2.5">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start justify-between gap-2 hover:text-accent"
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-ink">{item.title || item.url}</div>
                <div className="truncate font-mono text-[10px] text-muted">{item.url}</div>
              </div>
              <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
            </a>
            <button
              type="button"
              onClick={() => trackUrl(item)}
              className="inline-flex items-center gap-1 rounded-[6px] border border-line bg-surface px-2 py-1 text-[11px] text-ink-2 transition-colors hover:border-accent hover:text-ink"
            >
              {trackedUrls[item.url] ? (
                <>
                  <Check className="h-3 w-3 text-success" />
                  <span>In Outreach CRM</span>
                </>
              ) : (
                <>
                  <Plus className="h-3 w-3 text-accent" />
                  <span>Track in Outreach CRM</span>
                </>
              )}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NodeInspectorDrawer() {
  const report = useAiseoStore((s) => s.report);
  const graph = useAiseoStore((s) => s.graph);
  const selectedNodeId = useAiseoStore((s) => s.selectedNodeId);
  const setSelectedNodeId = useAiseoStore((s) => s.setSelectedNodeId);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);

  if (!report || !graph || !selectedNodeId) return null;
  const node = graph.nodes.find((n) => n.id === selectedNodeId);
  if (!node) return null;

  return (
    <aside className="flex w-full flex-col border-t border-line bg-surface lg:w-96 lg:border-l lg:border-t-0">
      <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
            {node.kind} node
          </div>
          <h3 className="truncate text-sm font-semibold text-ink">{node.label}</h3>
        </div>
        <button
          type="button"
          onClick={() => setSelectedNodeId(null)}
          className="rounded-[6px] p-1 text-ink-2 hover:bg-subtle hover:text-ink"
          aria-label="Close inspector"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {node.kind === "brand" && <BrandInspector report={report} />}
        {node.kind === "prompt" &&
          (() => {
            const probeIdx = Number(node.id.split(":").pop());
            const probe = report.visibility.prompt_results[probeIdx];
            return probe ? (
              <AnswerCard
                probe={probe}
                brandName={report.brand_name}
                extraCompetitors={report.competitors}
                defaultExpanded
                className="shadow-none"
              />
            ) : (
              <PromptInspector node={node} />
            );
          })()}
        {node.kind === "domain" && <DomainInspector node={node} brandName={report.brand_name} />}
        {node.kind === "competitor" && (
          <div className="space-y-3 text-xs text-ink-2">
            <div className="rounded-[8px] border border-line bg-canvas p-3">
              Mentions detected:{" "}
              <strong className="font-mono text-ink">{String(node.metadata.mentions ?? 0)}</strong>
            </div>
            <p>
              Click connected publisher discs in the 3D Constellation to inspect the exact third-party URLs recommending {node.label}.
            </p>
          </div>
        )}
      </div>

      <div className="border-t border-line p-3">
        <button
          type="button"
          onClick={() => setActiveWorkspace("fixes")}
          className="flex w-full items-center justify-center gap-1.5 rounded-[8px] border border-line bg-subtle px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-canvas"
        >
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          <span>Open action plan</span>
        </button>
      </div>
    </aside>
  );
}
