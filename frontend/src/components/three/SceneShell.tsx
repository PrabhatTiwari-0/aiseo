"use client";

import { AdaptiveDpr, PerformanceMonitor } from "@react-three/drei";
import { Canvas, type CanvasProps } from "@react-three/fiber";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { usePrefersReducedMotion } from "@/components/three/useScenePalette";
import { WebGLGuard } from "@/components/three/WebGLGuard";

export interface SceneShellProps {
  children: ReactNode;
  fallback: ReactNode;
  className?: string;
  camera?: CanvasProps["camera"];
  /** "demand" renders only on invalidate/interaction; "always" runs rAF while visible. */
  frameloop?: "always" | "demand";
  /** Enables subtle desktop-only postprocessing when GPU tier is high. */
  enablePostprocessing?: boolean;
  /** Optional background color passed to WebGL clear color. */
  backgroundColor?: string;
  onPointerMissed?: CanvasProps["onPointerMissed"];
  /** Describes the scene for screen readers (role="img"). Omit for decorative scenes. */
  label?: string;
  /** Adds bloom so emissive light glows (Night Market scenes). */
  bloom?: boolean;
}

/**
 * Shared R3F Canvas boundary with:
 * - IntersectionObserver + document.visibilityState pausing (frameloop="never" off-screen)
 * - Adaptive DPR & PerformanceMonitor GPU tiering
 * - prefers-reduced-motion awareness
 * - WebGLGuard error boundary & context fallback
 */
export function SceneShell({
  children,
  fallback,
  className = "h-full w-full",
  camera = { position: [0, 0, 8], fov: 40 },
  frameloop = "demand",
  enablePostprocessing = false,
  backgroundColor,
  onPointerMissed,
  label,
  bloom = false,
}: SceneShellProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [gpuTier, setGpuTier] = useState<"high" | "low">("high");
  const [isMobile, setIsMobile] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: "120px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Hover handlers set a pointer cursor on <body>; don't leave it behind if the scene unmounts mid-hover.
  useEffect(
    () => () => {
      document.body.style.cursor = "";
    },
    [],
  );

  useEffect(() => {
    const onVisibility = () => setTabVisible(document.visibilityState === "visible");
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const isActive = inView && tabVisible;
  const effectiveFrameloop: "always" | "demand" | "never" = !isActive
    ? "never"
    : reducedMotion
      ? "demand"
      : frameloop;

  const maxDpr = isMobile || gpuTier === "low" ? 1 : 1.75;
  const showEffects = enablePostprocessing && !isMobile && gpuTier === "high" && !reducedMotion;
  // Bloom is the world's light, not motion: keep it under reduced motion, drop it on weak GPUs.
  const showBloom = bloom && gpuTier === "high" && !isMobile;

  return (
    // OrbitControls sets touch-action: none (on R3F's wrapper div around the canvas), which
    // stops phones scrolling the page over it. pan-y hands vertical swipes back to the
    // browser; sideways drags still rotate.
    <div
      ref={containerRef}
      className={`${className} [&_*]:![touch-action:pan-y]`}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      <WebGLGuard fallback={fallback}>
        <Canvas
          dpr={[1, maxDpr]}
          frameloop={effectiveFrameloop}
          camera={camera}
          gl={{
            antialias: gpuTier === "high",
            powerPreference: "high-performance",
            alpha: !backgroundColor,
          }}
          onPointerMissed={onPointerMissed}
        >
          {backgroundColor && <color attach="background" args={[backgroundColor]} />}
          <AdaptiveDpr pixelated />
          <PerformanceMonitor
            onDecline={() => setGpuTier("low")}
            onIncline={() => setGpuTier("high")}
          />
          {children}
          {showBloom ? (
            <EffectComposer multisampling={0}>
              <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.55} luminanceSmoothing={0.25} />
              <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            </EffectComposer>
          ) : (
            showEffects && (
              <EffectComposer multisampling={0}>
                <Vignette eskil={false} offset={0.25} darkness={0.22} />
                <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
              </EffectComposer>
            )
          )}
        </Canvas>
      </WebGLGuard>
    </div>
  );
}
