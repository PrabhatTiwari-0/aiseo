"use client";

import { useEffect, useRef, useState } from "react";

import { useAiseoStore } from "@/store/useAiseoStore";

export function ScoreRing({
  score,
  projectedScore,
  size = 64,
  strokeWidth = 8,
  label,
  subLabel,
  className = "",
}: {
  score: number;
  projectedScore?: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  subLabel?: string;
  className?: string;
}) {
  const reducedMotion = useAiseoStore((s) => s.reducedMotion);
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const proj = projectedScore !== undefined ? Math.max(clamped, Math.min(100, Math.round(projectedScore))) : clamped;

  const [display, setDisplay] = useState(reducedMotion ? clamped : 0);
  const prevTarget = useRef(reducedMotion ? clamped : 0);

  useEffect(() => {
    if (reducedMotion) {
      setDisplay(clamped);
      prevTarget.current = clamped;
      return;
    }
    const from = prevTarget.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 600);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(from + (clamped - from) * eased);
      setDisplay(val);
      prevTarget.current = val;
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [clamped, reducedMotion]);

  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const circ = 2 * Math.PI * r;
  const currentOffset = circ - (display / 100) * circ;
  const projOffset = circ - (proj / 100) * circ;
  const strokeColor =
    clamped >= 75 ? "var(--accent-solid)" : clamped >= 45 ? "var(--warning)" : "var(--error)";

  return (
    <div
      role="img"
      aria-label={label ?? `Overall score ${clamped} of 100`}
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90">
        <circle
          cx={cx}
          cy={cx}
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth={strokeWidth}
        />
        {proj > clamped && (
          <circle
            cx={cx}
            cy={cx}
            r={r}
            fill="none"
            stroke="var(--accent-solid)"
            strokeOpacity={0.35}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={projOffset}
            className="transition-[stroke-dashoffset] duration-300"
          />
        )}
        <circle
          cx={cx}
          cy={cx}
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={currentOffset}
        />
      </svg>
      <div className="absolute flex flex-col items-center justify-center leading-none">
        <span
          className={`font-mono font-semibold tabular-nums text-ink ${
            size >= 72 ? "text-kpi" : size >= 56 ? "text-title-sm" : "text-body-sm"
          }`}
        >
          {display}
        </span>
        {subLabel && <span className="mt-0.5 text-caption text-muted">{subLabel}</span>}
      </div>
    </div>
  );
}
