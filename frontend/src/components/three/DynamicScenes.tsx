"use client";

import dynamic from "next/dynamic";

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
