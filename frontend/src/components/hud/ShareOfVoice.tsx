"use client";

import { EmptyState, Meter } from "@/components/hud/ui";
import { visibilityState } from "@/lib/layers";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { ScanReport } from "@/types/aiseo";

export function ShareOfVoice({ report }: { report: ScanReport }) {
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);
  const measured = visibilityState(report) === "measured";

  if (!measured) {
    return (
      <section aria-labelledby="sov-heading">
        <h2 id="sov-heading" className="mb-3 text-title-sm text-ink">
          Share of voice
        </h2>
        <EmptyState
          title="Not measured"
          body="Connect an AI engine key to measure real share of voice."
          ctaLabel="Connect engine"
          onCta={() => setScanModalOpen(true, true)}
          ghostPreview={
            <div className="space-y-2.5 text-left">
              {[72, 48, 30].map((w, i) => (
                <div key={i} className="space-y-1">
                  <div className="h-2.5 w-20 rounded bg-neutral-subtle" />
                  <Meter value={w} max={100} showLost={false} tone={i === 0 ? "accent" : "competitor"} />
                </div>
              ))}
            </div>
          }
        />
      </section>
    );
  }

  const shares = [...report.visibility.competitor_shares].sort(
    (a, b) => b.share_pct - a.share_pct || b.mentions - a.mentions,
  );
  const max = Math.max(1, ...shares.map((s) => s.share_pct));

  return (
    <section
      className="rounded-card border border-line bg-surface p-5"
      aria-labelledby="sov-heading"
    >
      <h2 id="sov-heading" className="text-title-sm text-ink">
        Share of voice
      </h2>

      {shares.length === 0 ? (
        <p className="mt-3 text-body-sm text-ink-2">No brand mentions detected.</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {shares.map((s) => (
            <li key={s.name} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-body-sm">
                <span className={`truncate ${s.is_target_brand ? "font-semibold text-accent-ink" : "text-ink"}`}>
                  {s.name}
                </span>
                <span className="shrink-0 font-mono text-caption tabular-nums text-ink-2">
                  {s.mentions} · {s.share_pct}%
                </span>
              </div>
              <Meter
                value={s.share_pct}
                max={max}
                showLost={false}
                tone={s.is_target_brand ? "accent" : "competitor"}
              />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
