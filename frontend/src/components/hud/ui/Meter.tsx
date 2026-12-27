export function Meter({
  value,
  max = 100,
  label,
  showLost = true,
  tone = "success",
  className = "",
}: {
  value: number;
  max?: number;
  label?: string;
  showLost?: boolean;
  tone?: "success" | "competitor" | "accent";
  className?: string;
}) {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(safeMax, value));
  const pct = (clamped / safeMax) * 100;
  const fillClass =
    tone === "competitor"
      ? "bg-competitor"
      : tone === "accent"
        ? "bg-accent-solid"
        : "bg-success";
  const trackClass = showLost ? "bg-error-subtle" : "bg-neutral-subtle";

  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
      aria-label={label ?? `${clamped} of ${safeMax}`}
      className={`h-1.5 w-full overflow-hidden rounded-full ${trackClass} ${className}`}
    >
      <div
        className={`h-full rounded-full transition-[width,background-color] duration-300 ${fillClass}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
