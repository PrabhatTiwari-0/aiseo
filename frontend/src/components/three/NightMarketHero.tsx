"use client";

import dynamic from "next/dynamic";
import { useRef } from "react";

import { LensMascot } from "@/components/lens/LensMascot";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { Finding, ScenePhase, SceneTheme } from "@/components/three/NightMarketScene";

const TONE_DOT: Record<Finding["tone"], string> = {
  good: "bg-success",
  warn: "bg-warning",
  bad: "border border-muted",
};

/** No-WebGL and loading state: the same story drawn flat (Lens over a glass stall). */
export function NightMarketFallback({ findings, siteLabel }: { findings: Finding[]; siteLabel: string }) {
  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <div className="glass relative w-[min(78%,320px)] rounded-[14px] p-4">
        <div className="mb-3 h-[3px] rounded-full bg-warning/80" />
        <p className="mb-2 truncate font-mono text-[11px] text-ink-2">{siteLabel}</p>
        <ul className="space-y-2">
          {findings.map((f) => (
            <li key={f.label} className="flex items-center gap-2 rounded-[8px] bg-subtle/70 px-2.5 py-2 text-[12px] text-ink-2">
              <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${TONE_DOT[f.tone]}`} />
              <span className="truncate">{f.label}</span>
            </li>
          ))}
        </ul>
      </div>
      <LensMascot mood="point" size={120} className="absolute right-[4%] top-[2%]" />
    </div>
  );
}

type SceneProps = {
  findings: Finding[];
  phase: ScenePhase;
  showLabels: boolean;
  siteLabel: string;
  label: string;
  theme: SceneTheme;
  wide: boolean;
  /** Where the stall sits horizontally; defaults suit the full-width hero (wide) or the phone window. */
  offsetX?: number;
};

const LABEL_DOT: Record<Finding["tone"], string> = {
  good: "bg-success shadow-[0_0_10px_var(--success)]",
  warn: "bg-warning shadow-[0_0_10px_var(--warning)]",
  bad: "border border-muted bg-transparent",
};

const Scene = dynamic(
  async () => {
    const [{ SceneShell }, { NightMarketScene }] = await Promise.all([
      import("@/components/three/SceneShell"),
      import("@/components/three/NightMarketScene"),
    ]);
    function Loaded(props: SceneProps) {
      const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
      return (
        <div className="relative h-full w-full">
          <SceneShell
            frameloop="always"
            bloom={props.theme === "dark"}
            label={props.label}
            camera={{ position: [0, 0.15, props.wide ? 10.4 : 8.6], fov: 34 }}
            fallback={<NightMarketFallback findings={props.findings} siteLabel={props.siteLabel} />}
          >
            <NightMarketScene
              findings={props.findings}
              phase={props.phase}
              showLabels={props.showLabels}
              siteLabel={props.siteLabel}
              theme={props.theme}
              offsetX={props.offsetX ?? (props.wide ? 1.6 : -0.95)}
              labelRefs={labelRefs}
            />
          </SceneShell>
          {props.showLabels && (
            <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
              {props.phase === "example" && (
                // Positioned by the scene (slot after the rows): marks the sample as not anyone's result.
                <div
                  ref={(el) => {
                    labelRefs.current[props.findings.length] = el;
                  }}
                  className="absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface/85 px-2.5 py-0.5 text-[11px] text-ink-2 opacity-0"
                >
                  <span className="font-semibold text-ink">Example</span>
                  <span className="font-mono">{props.siteLabel}</span>
                </div>
              )}
              {props.findings.map((f, i) => (
                <div
                  key={`${i}-${f.label}`}
                  ref={(el) => {
                    labelRefs.current[i] = el;
                  }}
                  className="absolute left-0 top-0 flex w-[200px] items-center justify-end gap-1.5 text-right text-[12px] leading-tight text-ink-2 opacity-0"
                >
                  <span className="line-clamp-2">{f.label}</span>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${LABEL_DOT[f.tone]}`} />
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }
    return Loaded;
  },
  { ssr: false, loading: () => null },
);

export function NightMarketHero(props: Omit<SceneProps, "theme">) {
  const theme = useAiseoStore((s) => s.theme);
  return <Scene {...props} theme={theme} />;
}
