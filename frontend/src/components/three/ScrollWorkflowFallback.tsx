/** Light, dependency-free fallback (safe to import eagerly; no Three.js). */
export const STAGE_LABELS = [
  { code: "01", label: "Audit your site" },
  { code: "02", label: "Ask the AI engines" },
  { code: "03", label: "Ship the fixes" },
];

export function ScrollWorkflowFallback() {
  return (
    <div className="flex h-full w-full flex-col justify-between bg-canvas p-5">
      <div className="text-[11px] font-medium text-muted">
        How a scan runs
      </div>
      <div className="space-y-2.5">
        {STAGE_LABELS.map((item) => (
          <div
            key={item.code}
            className="flex items-center justify-between rounded-[8px] border border-line bg-surface px-3 py-2"
          >
            <span className="text-[11px] font-medium tabular-nums text-accent">{item.code}</span>
            <span className="text-[12px] font-medium text-ink">{item.label}</span>
          </div>
        ))}
      </div>
      <div className="text-[11px] text-ink-2">
        Site audit → AI answer check → Ready-to-paste fixes
      </div>
    </div>
  );
}
