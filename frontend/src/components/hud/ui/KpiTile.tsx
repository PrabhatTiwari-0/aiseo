"use client";

import { AlertTriangle, ArrowDown, ArrowUp, Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { StatusPill } from "@/components/hud/ui/StatusPill";
import { useAiseoStore } from "@/store/useAiseoStore";

export interface KpiTileProps {
  label: string;
  value?: string | number;
  suffix?: string;
  delta?: number | null;
  deltaLabel?: string;
  spark?: number[];
  status?: "success" | "warning" | "error" | "simulated";
  badge?: string;
  sublabel?: string;
  empty?: {
    message?: string;
    ctaLabel: string;
    onCta: () => void;
  };
  className?: string;
}

function MiniSparkline({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const w = 64;
  const h = 20;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1, max - min);
  const coords = points.map((v, i) => {
    const x = (i / (points.length - 1)) * (w - 4) + 2;
    const y = h - 3 - ((v - min) / span) * (h - 6);
    return [x, y] as const;
  });
  const d = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = coords[coords.length - 1];

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible" aria-hidden>
      <path d={d} fill="none" stroke="var(--accent-ink)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="2.2" fill="var(--accent-ink)" />
    </svg>
  );
}

function useFirstMountCountUp(target: number | null) {
  const reducedMotion = useAiseoStore((s) => s.reducedMotion);
  const hasAnimated = useRef(false);
  const [val, setVal] = useState(target ?? 0);

  useEffect(() => {
    if (target === null) return;
    if (reducedMotion || hasAnimated.current) {
      setVal(target);
      hasAnimated.current = true;
      return;
    }
    hasAnimated.current = true;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 400);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reducedMotion]);

  return val;
}

export function KpiTile({
  label,
  value,
  suffix,
  delta,
  deltaLabel,
  spark,
  status,
  badge,
  sublabel,
  empty,
  className = "",
}: KpiTileProps) {
  const numericTarget = typeof value === "number" ? value : null;
  const animated = useFirstMountCountUp(numericTarget);
  const isMonoMetric =
    numericTarget !== null ||
    (value !== undefined && /^[+$]?[\d.,/%-]+$/.test(String(value).trim()));

  if (empty) {
    return (
      <div
        className={`flex min-h-[60px] flex-col justify-between rounded-card border border-dashed border-line bg-surface p-3.5 sm:p-5 ${className}`}
      >
        <div className="text-caption text-muted">{label}</div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <span className="text-body-sm font-medium text-ink-2">
            {empty.message ?? "Not measured"}
          </span>
          <button
            type="button"
            onClick={empty.onCta}
            className="inline-flex min-h-[32px] items-center text-body-sm font-medium text-accent-ink hover:underline"
          >
            {empty.ctaLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col justify-between rounded-card border border-line bg-surface p-4 sm:p-5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption text-muted">{label}</span>
        {badge ? (
          <StatusPill tone={status === "simulated" ? "simulated" : "neutral"}>{badge}</StatusPill>
        ) : (
          <>
            {status === "success" && <Check className="h-3.5 w-3.5 text-success-ink" aria-hidden />}
            {status === "warning" && <AlertTriangle className="h-3.5 w-3.5 text-warning-ink" aria-hidden />}
            {status === "error" && <X className="h-3.5 w-3.5 text-error-ink" aria-hidden />}
          </>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
        <div className="flex items-baseline gap-1 whitespace-nowrap">
          <span
            className={`${isMonoMetric ? "font-mono" : "font-sans font-semibold"} ${value === "Not measured" ? "text-lg sm:text-kpi" : "text-kpi"} tabular-nums text-ink`}
          >
            {numericTarget !== null ? animated : value}
          </span>
          {suffix && <span className="shrink-0 font-sans text-body-sm tabular-nums text-muted">{suffix}</span>}
        </div>
        {spark && spark.length >= 2 && <MiniSparkline points={spark} />}
      </div>

      {sublabel && <div className="mt-1.5 text-caption text-muted">{sublabel}</div>}

      {delta !== undefined && delta !== null && (
        <div className="mt-2 flex items-center gap-1 text-caption">
          {delta > 0 ? (
            <span className="inline-flex items-center gap-0.5 font-mono tabular-nums text-success-ink">
              <ArrowUp className="h-3 w-3" aria-hidden />+{delta}
            </span>
          ) : delta < 0 ? (
            <span className="inline-flex items-center gap-0.5 font-mono tabular-nums text-error-ink">
              <ArrowDown className="h-3 w-3" aria-hidden />
              {delta}
            </span>
          ) : (
            <span className="text-muted">No change</span>
          )}
          {deltaLabel && <span className="text-muted">{deltaLabel}</span>}
        </div>
      )}
    </div>
  );
}
