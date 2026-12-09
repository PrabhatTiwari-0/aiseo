import type { ReactNode } from "react";

import { EngineLogo } from "@/components/hud/ui/EngineLogo";

export function EmptyState({
  title,
  body,
  ctaLabel,
  onCta,
  showEngines = false,
  ghostPreview,
  className = "",
}: {
  title: string;
  body: string;
  ctaLabel?: string;
  onCta?: () => void;
  showEngines?: boolean;
  ghostPreview?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-card border border-dashed border-line bg-surface p-6 ${className}`}
    >
      {ghostPreview && (
        <div
          aria-hidden
          className="pointer-events-none mb-5 select-none opacity-20"
        >
          {ghostPreview}
        </div>
      )}

      <div className="relative z-10 mx-auto max-w-md space-y-2 text-center">
        {showEngines && (
          <div className="mb-2 flex items-center justify-center gap-3">
            <EngineLogo engine="gemini" size={18} />
            <EngineLogo engine="perplexity" size={18} />
            <EngineLogo engine="openai" size={18} />
          </div>
        )}
        <h3 className="text-title-sm text-ink">{title}</h3>
        <p className="text-body-sm text-ink-2">{body}</p>
        {ctaLabel && onCta && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onCta}
              className="inline-flex min-h-[36px] items-center justify-center rounded-btn bg-accent-solid px-4 py-2 text-body-sm font-medium text-white transition-colors hover:bg-accent-hover dark:text-accent-fg"
            >
              {ctaLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
