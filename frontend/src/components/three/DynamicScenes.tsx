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
      <div className="h-[300px] w-full overflow-hidden rounded-[12px] border border-line bg-canvas shadow-quiet">
        <ScrollWorkflowFallback />
      </div>
    ),
  },
);

export const DynamicAnswerOrbit = dynamic(
  () => import("@/components/three/AnswerOrbit").then((m) => m.AnswerOrbit),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center text-[12px] text-muted">
        Loading the 3D Answer Orbit…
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
