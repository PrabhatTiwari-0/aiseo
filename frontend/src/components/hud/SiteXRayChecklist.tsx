"use client";

import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";

import { buildXRayLayers } from "@/components/three/SiteXRayStack";
import { Badge } from "@/components/ui/Badge";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { TechnicalAuditResult } from "@/types/aiseo";

export function SiteXRayChecklist({ audit }: { audit: TechnicalAuditResult }) {
  const selectedXRayLayer = useAiseoStore((s) => s.selectedXRayLayer);
  const setSelectedXRayLayer = useAiseoStore((s) => s.setSelectedXRayLayer);

  const layers = buildXRayLayers(audit);

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-6">
      <div className="mb-4">
        <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
          Technical AI-Readiness Checklist
        </div>
        <h2 className="mt-1 text-base font-semibold text-ink">
          5-Layer Site Audit — How AI Crawlers Read Your Website
        </h2>
        <p className="text-[13px] text-ink-2">
          Select any layer below to inspect detailed findings and copyable fixes on the right.
        </p>
      </div>

      <div className="space-y-2.5">
        {layers.map((layer) => {
          const active = selectedXRayLayer === layer.index;
          const Icon =
            layer.severity === "pass"
              ? CheckCircle2
              : layer.severity === "warning"
                ? AlertTriangle
                : XCircle;
          const iconColor =
            layer.severity === "pass"
              ? "text-success"
              : layer.severity === "warning"
                ? "text-warning"
                : "text-error";

          return (
            <button
              key={layer.index}
              type="button"
              onClick={() => setSelectedXRayLayer(layer.index)}
              className={`flex w-full items-center justify-between gap-4 rounded-[10px] border p-4 text-left transition-colors ${
                active
                  ? "border-accent bg-accent/10 shadow-quiet"
                  : "border-line bg-surface hover:border-accent/50"
              }`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
                <div className="min-w-0">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
                    {layer.code}
                  </div>
                  <div className="text-sm font-semibold text-ink">{layer.title}</div>
                  <div className="mt-0.5 truncate text-[13px] text-ink-2">{layer.subtitle}</div>
                </div>
              </div>

              <Badge
                tone={
                  layer.severity === "pass"
                    ? "success"
                    : layer.severity === "warning"
                      ? "warning"
                      : "error"
                }
                mono
              >
                {layer.severity}
              </Badge>
            </button>
          );
        })}
      </div>
    </div>
  );
}
