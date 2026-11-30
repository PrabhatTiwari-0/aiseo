"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";

import { AnswerCard } from "@/components/hud/AnswerCard";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { GraphPayload, ScanReport } from "@/types/aiseo";

type AnswerFilter = "all" | "mentioned" | "absent";

/** 2D "AI Answers" view: one readable card per buyer question, plus most-cited sources. */
export function Citation2DFallback({
  report,
}: {
  report: ScanReport;
  graph: GraphPayload;
}) {
  const engineFilter = useAiseoStore((s) => s.engineFilter);
  const [filter, setFilter] = useState<AnswerFilter>("all");

  const byEngine = report.visibility.prompt_results.filter(
    (p) => engineFilter === "all" || p.engine === engineFilter,
  );
  const mentionedCount = byEngine.filter((p) => p.brand_mentioned).length;
  const visible = byEngine.filter((p) =>
    filter === "all" ? true : filter === "mentioned" ? p.brand_mentioned : !p.brand_mentioned,
  );

  const filters: Array<{ id: AnswerFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: byEngine.length },
    { id: "absent", label: "Not mentioned", count: byEngine.length - mentionedCount },
    { id: "mentioned", label: "Mentioned", count: mentionedCount },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-4 p-5">
        <header>
          <h2 className="text-[17px] font-semibold text-ink">What AI tells buyers</h2>
          <p className="mt-0.5 text-[13px] text-ink-2">
            <strong className={mentionedCount ? "text-success" : "text-error"}>
              {report.brand_name}
            </strong>{" "}
            was mentioned in{" "}
            <strong className="tabular-nums text-ink">
              {mentionedCount} of {byEngine.length}
            </strong>{" "}
            answers{engineFilter !== "all" ? ` from ${engineFilter}` : ""}. Your brand is
            highlighted in green, other brands in amber.
          </p>
        </header>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter answers">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={`rounded-[6px] border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                filter === f.id
                  ? "border-accent bg-accent/10 text-ink"
                  : "border-line bg-surface text-ink-2 hover:text-ink"
              }`}
            >
              {f.label} <span className="tabular-nums text-muted">{f.count}</span>
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {visible.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-line p-6 text-center text-[13px] text-ink-2">
              No answers match this filter.
            </div>
          ) : (
            visible.map((probe, idx) => (
              <AnswerCard
                key={`${probe.engine}-${probe.prompt}-${idx}`}
                probe={probe}
                brandName={report.brand_name}
                extraCompetitors={report.competitors}
              />
            ))
          )}
        </div>

        {report.visibility.top_citation_domains.length > 0 && (
          <section className="rounded-[12px] border border-line bg-surface p-4">
            <h3 className="text-[14px] font-semibold text-ink">Sources AI trusts most</h3>
            <p className="mt-0.5 text-[12px] text-ink-2">
              Getting listed or reviewed on these sites is the fastest off-site way into these
              answers.
            </p>
            <ul className="mt-3 divide-y divide-line">
              {report.visibility.top_citation_domains.map((d) => {
                const example = report.visibility.top_citation_urls.find(
                  (u) => u.domain === d.domain,
                );
                return (
                  <li key={d.domain} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[12px] text-ink">{d.domain}</div>
                      {example?.title && (
                        <div className="truncate text-[12px] text-ink-2">{example.title}</div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-[12px] tabular-nums text-muted">
                        cited {d.count}×
                      </span>
                      {example && (
                        <a
                          href={example.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${d.domain}`}
                          className="text-muted hover:text-accent"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
