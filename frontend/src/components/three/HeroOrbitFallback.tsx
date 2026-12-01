/**
 * Static stand-in for the hero orbit when WebGL or the demo data is unavailable.
 * Dependency-free (no Three.js), so it is safe to import eagerly as a loading state.
 */
export function HeroOrbitFallback() {
  return (
    <div className="flex h-full w-full flex-col justify-between bg-subtle/60 p-5">
      <div className="text-[12px] font-medium text-ink-2">How AI search answers rank brands</div>
      <div className="my-auto flex items-center justify-center">
        <svg viewBox="0 0 180 180" className="h-44 w-44" aria-hidden="true">
          {[22, 40, 58, 76].map((r) => (
            <circle key={r} cx="90" cy="90" r={r} fill="none" stroke="var(--border)" strokeWidth="1" />
          ))}
          <line x1="90" y1="90" x2="90" y2="14" stroke="var(--muted)" strokeOpacity="0.5" />
          <line x1="90" y1="90" x2="156" y2="128" stroke="var(--muted)" strokeOpacity="0.5" />
          <circle cx="90" cy="68" r="5" fill="var(--success)" />
          <circle cx="90" cy="50" r="4" fill="var(--muted)" />
          <circle cx="121" cy="108" r="4" fill="var(--muted)" />
          <circle cx="156" cy="128" r="6" fill="none" stroke="var(--error)" strokeWidth="2.5" />
        </svg>
      </div>
      <div className="text-[12px] text-ink-2">Closer to the centre = recommended higher.</div>
    </div>
  );
}
