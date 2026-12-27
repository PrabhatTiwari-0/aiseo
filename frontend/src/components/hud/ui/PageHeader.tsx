import type { ReactNode } from "react";

import { KpiTile, type KpiTileProps } from "@/components/hud/ui/KpiTile";

export function PageHeader({
  title,
  badge,
  tooltip,
  actions,
  kpis = [],
  className = "",
}: {
  title: string;
  badge?: ReactNode;
  tooltip?: string;
  actions?: ReactNode;
  kpis?: KpiTileProps[];
  className?: string;
}) {
  return (
    <header className={`workspace-heading space-y-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-title text-ink">{title}</h1>
            {badge}
          </div>
          {tooltip && <p className="mt-1 max-w-prose text-sm text-ink-2">{tooltip}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {kpis.length > 0 && (
        <div
          className={`grid grid-cols-2 gap-4 sm:gap-6 ${
            kpis.length === 3 ? "lg:grid-cols-3" : kpis.length === 2 ? "lg:grid-cols-2" : "lg:grid-cols-4"
          }`}
        >
          {kpis.slice(0, 4).map((kpi, idx) => (
            <KpiTile key={`${kpi.label}-${idx}`} {...kpi} />
          ))}
        </div>
      )}
    </header>
  );
}
