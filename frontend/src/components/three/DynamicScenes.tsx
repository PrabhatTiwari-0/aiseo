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
      <div className="flex h-full w-full items-center justify-center font-mono text-xs text-muted">
        Initializing 3D Site X-Ray…
      </div>
    ),
  },
);

export const DynamicAuth3DOrbit = dynamic(
  () => import("@/components/three/Auth3DBackdrop").then((m) => m.Auth3DBackdrop),
  {
    ssr: false,
    loading: () => (
      <div className="h-full w-full bg-[#090D0B] bg-[radial-gradient(circle_at_50%_45%,rgba(16,185,129,0.18),transparent_62%)]" />
    ),
  },
);
