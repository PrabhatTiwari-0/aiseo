"use client";

import { History, Sparkles, X } from "lucide-react";
import { useMemo } from "react";

import { buildOrbitModel } from "@/lib/answerOrbit";
import { fetchSandbox, fetchScanWithGraph } from "@/lib/api";
import { useAiseoStore, type EngineFilter } from "@/store/useAiseoStore";

const ENGINE_FILTERS: Array<{ id: EngineFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "gemini", label: "Gemini" },
  { id: "perplexity", label: "Perplexity" },
  { id: "openai", label: "OpenAI" },
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const report = useAiseoStore((s) => s.report);
  const orbit = useMemo(() => (report ? buildOrbitModel(report).insights : null), [report]);
  const history = useAiseoStore((s) => s.history);
  const activeWorkspace = useAiseoStore((s) => s.activeWorkspace);
  const renderDimension = useAiseoStore((s) => s.renderDimension);
  const engineFilter = useAiseoStore((s) => s.engineFilter);
  const setEngineFilter = useAiseoStore((s) => s.setEngineFilter);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);

  if (!report) return null;

  const missedCount = report.visibility.prompt_results.filter((p) => !p.brand_mentioned).length;
  const totalPrompts = report.visibility.prompt_results.length;
  const passCount = report.technical_audit.findings.filter((f) => f.severity === "pass").length;
  const warnCount = report.technical_audit.findings.filter((f) => f.severity === "warning").length;
  const critCount = report.technical_audit.findings.filter((f) => f.severity === "critical").length;

  return (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6 overflow-y-auto p-4">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
            Executive Score
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-[26px] font-semibold tabular-nums text-ink">
              {report.overall_score}
            </span>
            <span className="font-mono text-xs text-muted">/ 100</span>
          </div>
          <p className="mt-1 text-[12px] leading-snug text-ink-2">
            {missedCount > 0
              ? `Omitted on ${missedCount} of ${totalPrompts} buyer prompts.`
              : `Appearing across all ${totalPrompts} probed prompts.`}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-[8px] border border-line bg-canvas px-2.5 py-2">
              <div className="text-[10px] text-muted">Readiness</div>
              <div className="font-mono text-[14px] font-semibold tabular-nums text-ink">
                {report.technical_audit.readiness_score}
              </div>
            </div>
            <div className="rounded-[8px] border border-line bg-canvas px-2.5 py-2">
              <div className="text-[10px] text-muted">Visibility</div>
              <div className="font-mono text-[14px] font-semibold tabular-nums text-accent">
                {report.visibility.visibility_score}
              </div>
            </div>
          </div>
        </div>

        {activeWorkspace === "constellation" && (
          <div>
            <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted">
              Engine Filter
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ENGINE_FILTERS.map((f) => {
                const active = engineFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setEngineFilter(f.id)}
                    className={`rounded-[6px] border px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors ${
                      active
                        ? "border-accent bg-accent/10 font-medium text-ink"
                        : "border-line bg-canvas text-ink-2 hover:text-ink"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
              Scans
            </span>
            <button
              type="button"
              onClick={async () => {
                const data = await fetchSandbox();
                setReportAndGraph(data.report, data.graph);
                onNavigate?.();
              }}
              className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-accent hover:underline"
            >
              <Sparkles className="h-2.5 w-2.5" />
              <span>Kova Sandbox</span>
            </button>
          </div>

          <div className="space-y-1">
            {history.length === 0 ? (
              <div className="rounded-[8px] border border-line bg-canvas px-3 py-2.5 text-[11px] text-ink-2">
                Viewing Kova CRM sandbox. Run New Scan to save audits.
              </div>
            ) : (
              history.slice(0, 8).map((item) => {
                const active = report.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={async () => {
                      const data = await fetchScanWithGraph(item.id);
                      setReportAndGraph(data.report, data.graph);
                      onNavigate?.();
                    }}
                    className={`flex w-full items-center justify-between rounded-[6px] border px-2.5 py-1.5 text-left text-xs transition-colors ${
                      active
                        ? "border-accent/50 bg-subtle font-medium text-ink"
                        : "border-transparent bg-canvas text-ink-2 hover:border-line hover:text-ink"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <History className="h-3 w-3 shrink-0 text-muted" />
                      <span className="truncate">{item.brand_name}</span>
                    </span>
                    <span className="ml-2 font-mono text-[10px] text-muted">
                      {item.overall_score}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {activeWorkspace === "constellation" && renderDimension === "3d" && orbit && (
        <div className="border-t border-line p-4 text-[12px] text-ink-2">
          <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted">What you&apos;re looking at</div>
          <ul className="space-y-1.5">
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-success" aria-hidden />
              {orbit.brandName} (you) · in {orbit.mentioned} of {orbit.answers} answers
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-muted" aria-hidden />
              Other brands recommended
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-error" aria-hidden />
              You weren&apos;t mentioned ({orbit.missing})
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rotate-45 bg-warning" aria-hidden />
              Websites AI quoted ({orbit.domainCount})
            </li>
          </ul>
          <p className="mt-2 text-[11px] text-muted">Closer to the centre = ranked higher.</p>
        </div>
      )}

      {activeWorkspace === "xray" && (
        <div className="border-t border-line p-4 text-[11px] text-ink-2">
          <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted">
            Audit Summary
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
            <div className="rounded-[6px] border border-line bg-canvas py-1.5">
              <div className="text-[10px] text-success">PASS</div>
              <div className="text-xs font-semibold text-ink">{passCount}</div>
            </div>
            <div className="rounded-[6px] border border-line bg-canvas py-1.5">
              <div className="text-[10px] text-warning">WARN</div>
              <div className="text-xs font-semibold text-ink">{warnCount}</div>
            </div>
            <div className="rounded-[6px] border border-line bg-canvas py-1.5">
              <div className="text-[10px] text-error">CRIT</div>
              <div className="text-xs font-semibold text-ink">{critCount}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function LeftRail() {
  const mobileSidebarOpen = useAiseoStore((s) => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useAiseoStore((s) => s.setMobileSidebarOpen);

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-line bg-surface lg:block">
        <SidebarContent />
      </aside>

      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/40 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <aside
            className="flex h-full w-72 flex-col border-r border-line bg-surface shadow-quiet-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="font-mono text-xs font-semibold text-ink">Workspace</span>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="Close sidebar"
                className="rounded-[6px] p-1 text-ink-2 hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <SidebarContent onNavigate={() => setMobileSidebarOpen(false)} />
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
