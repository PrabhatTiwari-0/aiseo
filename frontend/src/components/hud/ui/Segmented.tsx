"use client";

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = "Filter options",
  className = "",
}: {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex min-h-[32px] items-center gap-0.5 rounded-btn border border-line bg-surface p-0.5 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-control px-3 py-1 text-body-sm font-medium transition-colors whitespace-nowrap ${
              active
                ? "bg-neutral-subtle text-ink"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="font-mono text-caption tabular-nums text-ink-2">{opt.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
