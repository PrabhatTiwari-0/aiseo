import { Check, X } from "lucide-react";

import { contentSignals } from "@/lib/contentSignals";
import type { AnswerFirstMetrics } from "@/types/aiseo";

/** Answer-ready content checks: ✓/✗, name, what was found, and what passing needs. */
export function ContentChecklist({
  metrics,
  compact = false,
}: {
  metrics: AnswerFirstMetrics;
  compact?: boolean;
}) {
  const signals = contentSignals(metrics);

  if (compact) {
    // One wrapped line for table reason cells: failing checks first.
    const ordered = [...signals].sort((a, b) => Number(a.pass) - Number(b.pass));
    return (
      <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-body-sm text-ink-2" aria-label="Content checks">
        {ordered.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1">
            {s.pass ? (
              <Check className="h-3.5 w-3.5 text-success-ink" aria-label="Pass" />
            ) : (
              <X className="h-3.5 w-3.5 text-error-ink" aria-label="Missing" />
            )}
            <span>{s.label}</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="divide-y divide-line" aria-label="Content checks">
      {signals.map((s) => (
        <li
          key={s.key}
          className="flex flex-col gap-0.5 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
        >
          <span className="inline-flex min-w-0 items-center gap-2 text-body-sm text-ink">
            {s.pass ? (
              <Check className="h-4 w-4 shrink-0 text-success-ink" aria-label="Pass" />
            ) : (
              <X className="h-4 w-4 shrink-0 text-error-ink" aria-label="Missing" />
            )}
            <span>{s.label}</span>
          </span>
          <span className="pl-6 text-body-sm tabular-nums text-ink-2 sm:shrink-0 sm:pl-0 sm:text-right">
            {s.value}
            {!s.pass && <span className="text-ink-2"> · need {s.target}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
