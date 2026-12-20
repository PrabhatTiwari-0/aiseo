"use client";

import dynamic from "next/dynamic";

import { HeroOrbitFallback } from "@/components/three/HeroOrbitFallback";
import { ScrollWorkflowFallback } from "@/components/three/ScrollWorkflowFallback";

export const DynamicHeroOrbit = dynamic(
  () => import("@/components/three/HeroOrbit").then((m) => m.HeroOrbit),
  {
    ssr: false,
    loading: () => (
      <div className="h-[340px] w-full overflow-hidden rounded-[12px] border border-line bg-surface shadow-quiet">
        <HeroOrbitFallback />
      </div>
    ),
  },
);

export const DynamicScrollWorkflowScene = dynamic(
  () =>
    import("@/components/three/ScrollWorkflowScene").then(
      (m) => m.ScrollWorkflowScene,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-[300px] w-full overflow-hidden rounded-[12px] border border-line bg-canvas shadow-quiet">
        <ScrollWorkflowFallback />
      </div>
    ),
  },
);

export const DynamicSiteXRayStack = dynamic(
  () =>
    import("@/components/three/SiteXRayStack").then((m) => m.SiteXRayStack),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center text-[13px] text-muted">
        Loading 3D view…
      </div>
    ),
  },
);
