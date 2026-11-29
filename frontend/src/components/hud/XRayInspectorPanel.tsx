"use client";

import { buildXRayLayers } from "@/components/three/SiteXRayStack";
import { Badge } from "@/components/ui/Badge";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { TechnicalAuditResult } from "@/types/aiseo";

export function XRayInspectorPanel({ audit }: { audit: TechnicalAuditResult }) {
  const selectedXRayLayer = useAiseoStore((s) => s.selectedXRayLayer);
  const setSelectedXRayLayer = useAiseoStore((s) => s.setSelectedXRayLayer);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);

  const layers = buildXRayLayers(audit);
  const activeLayer = layers[selectedXRayLayer] ?? layers[0];
  const layerFindings = audit.findings.filter((f) => f.category === activeLayer.category);

  return (
    <aside className="flex w-full flex-col border-t border-line bg-surface lg:w-[430px] lg:border-l lg:border-t-0">
      <div className="border-b border-line px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
              Technical AI-Readiness
            </div>
            <h3 className="text-sm font-semibold text-ink">5-Layer Crawler X-Ray</h3>
          </div>
          <div className="rounded-[6px] border border-line bg-canvas px-2.5 py-1 font-mono text-sm font-semibold tabular-nums text-accent">
            {audit.readiness_score}/100
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {layers.map((layer) => {
            const active = layer.index === activeLayer.index;
            return (
              <button
                key={layer.index}
                type="button"
                onClick={() => setSelectedXRayLayer(layer.index)}
                className={`rounded-[6px] border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                  active
                    ? "border-accent bg-accent/10 font-medium text-ink"
                    : "border-line bg-canvas text-ink-2 hover:text-ink"
                }`}
              >
                0{layer.index + 1}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        <div>
          <div className="font-mono text-[10px] text-muted">{activeLayer.code}</div>
          <h4 className="text-sm font-semibold text-ink">{activeLayer.title}</h4>
          <p className="mt-0.5 text-ink-2">{activeLayer.subtitle}</p>
        </div>

        <div className="space-y-2.5">
          {layerFindings.map((finding, i) => (
            <div
              key={`${finding.title}-${i}`}
              className="rounded-[8px] border border-line bg-canvas p-3"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">{finding.title}</span>
                <Badge
                  tone={
                    finding.severity === "pass"
                      ? "success"
                      : finding.severity === "warning"
                        ? "warning"
                        : "error"
                  }
                  mono
                >
                  {finding.severity}
                </Badge>
              </div>
              <p className="text-ink-2">{finding.detail}</p>
              <p className="mt-1.5 text-ink">
                <span className="font-semibold text-accent">Fix: </span>
                {finding.recommendation}
              </p>
            </div>
          ))}
        </div>

        {activeLayer.category === "rendering" && audit.render_check.js_diff?.checked && (
          <div className="rounded-[8px] border border-line bg-canvas p-3">
            <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-accent">
              Headless JS-vs-HTML Diff ({audit.render_check.js_diff.engine})
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-[10px] text-muted">Raw HTML</div>
                <div className="font-mono text-sm font-semibold text-ink">
                  {audit.render_check.js_diff.raw_word_count}w
                </div>
              </div>
              <div>
                <div className="text-[10px] text-muted">Rendered DOM</div>
                <div className="font-mono text-sm font-semibold text-ink">
                  {audit.render_check.js_diff.rendered_word_count}w
                </div>
              </div>
              <div>
                <div className="text-[10px] text-muted">Hidden in JS</div>
                <div className="font-mono text-sm font-semibold text-warning">
                  {audit.render_check.js_diff.hidden_pct}%
                </div>
              </div>
            </div>
          </div>
        )}

        {activeLayer.category === "crawlers" && (
          <div className="overflow-hidden rounded-[8px] border border-line bg-canvas">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="px-2.5 py-2">Bot</th>
                  <th className="px-2.5 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {audit.crawler_statuses.map((bot) => (
                  <tr key={bot.bot_name} className="border-b border-line/60 last:border-0">
                    <td className="px-2.5 py-1.5 font-mono text-ink">{bot.bot_name}</td>
                    <td className="px-2.5 py-1.5">
                      <span
                        className={`font-mono text-[10px] uppercase ${
                          bot.status === "allowed"
                            ? "text-success"
                            : bot.status === "blocked"
                              ? "text-error"
                              : "text-warning"
                        }`}
                      >
                        {bot.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="border-t border-line p-3">
        <button
          type="button"
          onClick={() => setActiveWorkspace("fixes")}
          className="w-full rounded-[8px] border border-line bg-subtle px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-canvas"
        >
          View Copyable Fixes in Fix Studio
        </button>
      </div>
    </aside>
  );
}
