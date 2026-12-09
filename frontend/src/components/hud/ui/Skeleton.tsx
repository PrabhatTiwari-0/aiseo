export function SkeletonBlock({ className = "h-4 w-24" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`animate-pulse motion-reduce:animate-none rounded-control bg-neutral-subtle ${className}`}
    />
  );
}

export function SkeletonTileRow() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-hidden>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-card border border-line bg-surface p-5 space-y-2.5">
          <SkeletonBlock className="h-3 w-20" />
          <SkeletonBlock className="h-7 w-16" />
          <SkeletonBlock className="h-3 w-28" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTableRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface" aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex h-[44px] items-center justify-between border-b border-line px-3 last:border-0">
          <SkeletonBlock className="h-3.5 w-1/2" />
          <SkeletonBlock className="h-5 w-20" />
        </div>
      ))}
    </div>
  );
}
