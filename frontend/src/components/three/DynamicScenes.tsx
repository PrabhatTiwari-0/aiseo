"use client";

import dynamic from "next/dynamic";

import { HeroArtifactFallback } from "@/components/three/HeroArtifact";
import { ScrollWorkflowFallback } from "@/components/three/ScrollWorkflowScene";

export const DynamicHeroArtifact = dynamic(
  () => import("@/components/three/HeroArtifact").then((m) => m.HeroArtifact),
  {
    ssr: false,
    loading: () => (
      <div className="h-[320px] w-full overflow-hidden rounded-[12px] border border-line bg-surface shadow-quiet">
        <HeroArtifactFallback />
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
      <div className="h-[260px] w-full overflow-hidden rounded-[12px] border border-line bg-canvas shadow-quiet">
        <ScrollWorkflowFallback />
      </div>
    ),
  },
);

export const DynamicCitationConstellation = dynamic(
  () =>
    import("@/components/three/CitationConstellation").then(
      (m) => m.CitationConstellation,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center font-mono text-xs text-muted">
        Initializing 3D Citation Constellation…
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
