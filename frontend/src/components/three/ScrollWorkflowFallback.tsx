/** Light, dependency-free fallback (safe to import eagerly; no Three.js). */
export const STAGE_LABELS = [
  { code: "01", label: "Audit your site" },
  { code: "02", label: "Ask the AI engines" },
  { code: "03", label: "Ship the fixes" },
];

export function ScrollWorkflowFallback() {
  return (
    <div className="flex h-full w-full flex-col justify-between bg-canvas p-5">
      <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
        PIPELINE ARCHITECTURE
      </div>
      <div className="space-y-2.5">
        {STAGE_LABELS.map((item) => (
          <div
            key={item.code}
            className="flex items-center justify-between rounded-[8px] border border-line bg-surface px-3 py-2"
          >
            <span className="font-mono text-[11px] text-accent">{item.code}</span>
            <span className="text-[12px] font-medium text-ink">{item.label}</span>
          </div>
        ))}
      </div>
      <div className="font-mono text-[11px] text-ink-2">
        Deterministic Audit → Grounded Probe → Deployable Artifacts
      </div>
    </div>
  );
}
