import { Info } from "lucide-react";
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
    <header className={`space-y-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-title text-ink">{title}</h1>
          {badge}
          {tooltip && (
            <span
              role="img"
              title={tooltip}
              aria-label={tooltip}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-neutral-subtle hover:text-ink"
            >
              <Info className="h-4 w-4" aria-hidden />
            </span>
          )}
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
