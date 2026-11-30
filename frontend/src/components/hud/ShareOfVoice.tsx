"use client";

import type { ScanReport } from "@/types/aiseo";

/**
 * Ranked horizontal bars of each brand's share of all brand mentions.
 * Emphasis form: the target brand in the accent hue, competitors in de-emphasis gray.
 */
export function ShareOfVoice({ report }: { report: ScanReport }) {
  const shares = [...report.visibility.competitor_shares].sort(
    (a, b) => b.share_pct - a.share_pct || b.mentions - a.mentions,
  );
  const max = Math.max(1, ...shares.map((s) => s.share_pct));
  const position = shares.findIndex((s) => s.is_target_brand) + 1;
  const answers = report.visibility.prompt_results.length;

  return (
    <section
      className="rounded-[12px] border border-line bg-surface p-5"
      aria-labelledby="sov-heading"
    >
      <h2 id="sov-heading" className="text-[15px] font-semibold text-ink">
        Share of voice
      </h2>
      <p className="mt-0.5 text-[12px] text-ink-2">
        Each brand&apos;s share of all brand mentions across {answers} AI answer
        {answers === 1 ? "" : "s"}.
      </p>

      {shares.length === 0 ? (
        <p className="mt-4 text-[13px] text-ink-2">No brands were mentioned in these answers.</p>
      ) : (
        <>
          <p className="mt-3 text-[13px] text-ink">
            {position > 0 ? (
              <>
                <strong>{report.brand_name}</strong> is{" "}
                <strong>
                  #{position} of {shares.length}
                </strong>{" "}
                brands by mentions.
              </>
            ) : (
              <>
                <strong>{report.brand_name}</strong> wasn&apos;t mentioned at all.
              </>
            )}
          </p>

          <ol className="mt-3 space-y-2.5">
            {shares.map((s) => (
              <li
                key={s.name}
                title={`${s.name}: ${s.mentions} mention${s.mentions === 1 ? "" : "s"} · ${s.share_pct}% of all brand mentions`}
                className="group"
              >
                <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
                  <span className={`truncate ${s.is_target_brand ? "font-semibold text-ink" : "text-ink"}`}>
                    {s.name}
                    {s.is_target_brand && <span className="ml-1 text-[12px] font-normal text-ink-2">(you)</span>}
                  </span>
                  <span className="shrink-0 tabular-nums text-ink-2">
                    {s.share_pct}%
                    <span className="ml-1.5 text-[12px] text-muted">
                      {s.mentions} mention{s.mentions === 1 ? "" : "s"}
                    </span>
                  </span>
                </div>
                <div className="h-2.5 w-full" aria-hidden>
                  <div
                    className={`h-full rounded-r-[4px] transition-opacity group-hover:opacity-80 ${
                      s.is_target_brand ? "bg-accent" : "bg-muted/45"
                    }`}
                    style={{ width: `${Math.max(1.5, (s.share_pct / max) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
