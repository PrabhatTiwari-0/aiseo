"use client";

import { ActionPlanSection } from "@/components/hud/ActionPlanSection";
import type { ScanReport } from "@/types/aiseo";

export function FixesStudio({ report }: { report: ScanReport }) {
  return <ActionPlanSection report={report} />;
}
