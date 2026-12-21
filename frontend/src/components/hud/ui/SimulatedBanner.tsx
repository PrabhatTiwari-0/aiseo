import { EXAMPLE_SCAN_ID } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";

import { EngineLogo } from "./EngineLogo";

/** The one page-level notice that answers on this page are simulated. */
export function SimulatedBanner({ text, onConnect }: { text: string; onConnect: () => void }) {
  // In the example report there's nothing to connect: say what it is, without a dead-end button.
  const isExample = useAiseoStore((s) => s.report?.id === EXAMPLE_SCAN_ID);
  return (
    <div
      role="status"
      className="flex min-h-[48px] flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-2"
    >
      <div className="flex items-center gap-2.5 text-body-sm text-ink-2">
        <span className="flex items-center gap-1.5" aria-hidden>
          <EngineLogo engine="gemini" size={16} />
          <EngineLogo engine="perplexity" size={16} />
          <EngineLogo engine="openai" size={16} />
        </span>
        <span>{isExample ? "This is an example report. Its AI answers are simulated." : text}</span>
      </div>
      {!isExample && (
      <button
        type="button"
        onClick={onConnect}
        className="inline-flex min-h-[32px] items-center rounded-btn border border-line bg-canvas px-3 text-body-sm font-medium text-ink transition-colors hover:bg-neutral-subtle"
      >
        Connect engine
      </button>
      )}
    </div>
  );
}
