"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { type MutableRefObject, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { InstrumentStage } from "@/components/three/InstrumentStage";
import { SceneShell } from "@/components/three/SceneShell";
import { useScenePalette } from "@/components/three/useScenePalette";

const STAGE_LABELS = [
  { code: "01", label: "Audit your site" },
  { code: "02", label: "Ask the AI engines" },
  { code: "03", label: "Ship the fixes" },
];

/** Hands the canvas's invalidate() to the page so scroll updates can request a frame. */
function InvalidateBridge({ invalidateRef }: { invalidateRef: MutableRefObject<(() => void) | null> }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidateRef.current = invalidate;
    invalidate();
    return () => {
      invalidateRef.current = null;
    };
  }, [invalidate, invalidateRef]);
  return null;
}

function WorkflowLayers({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const palette = useScenePalette("light");
  const groupRef = useRef<THREE.Group | null>(null);
  const layerRefs = useRef<(THREE.Mesh | null)[]>([]);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const { camera } = useThree();

  const layerColors = useMemo(
    () => ["#FFFFFF", "#EAECE5", palette.accent],
    [palette.accent],
  );

  useFrame(() => {
    const p = progressRef.current;

    if (groupRef.current) {
      groupRef.current.rotation.y = THREE.MathUtils.lerp(-0.45, 0.35, p);
    }

    // Spread layers apart in stage 1-2, then align cleanly in stage 3
    const spread = Math.sin(p * Math.PI) * 0.95 + 0.55;
    layerRefs.current.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.position.y = (i - 1) * spread;
      mesh.rotation.z = (i - 1) * (1 - p) * 0.08;
    });

    if (ringRef.current) {
      const s = THREE.MathUtils.lerp(0.75, 1.28, p);
      ringRef.current.scale.setScalar(s);
    }

    camera.position.y = THREE.MathUtils.lerp(2.2, 3.1, p);
    camera.lookAt(0, 0, 0);
  });

  return (
    <>
      <InstrumentStage
        ringColor={palette.ringFloor}
        accentColor={palette.accent}
        radii={[2.6, 4.4]}
        position={[0, -2.2, 0]}
        ambientIntensity={0.95}
        keyIntensity={1.0}
      />

      <group ref={groupRef}>
        {[0, 1, 2].map((idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              layerRefs.current[idx] = el;
            }}
            position={[0, (idx - 1) * 0.65, 0]}
          >
            <boxGeometry args={[3.4 - idx * 0.25, 0.14, 2.2 - idx * 0.18]} />
            <meshStandardMaterial
              color={layerColors[idx]}
              roughness={0.42}
              metalness={0.14}
            />
          </mesh>
        ))}

        <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.35, 0.014, 12, 84]} />
          <meshBasicMaterial color={palette.accent} transparent opacity={0.5} />
        </mesh>
      </group>
    </>
  );
}

export function ScrollWorkflowFallback() {
  return (
    <div className="flex h-full w-full flex-col justify-between bg-canvas p-5">
      <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
        PIPELINE ARCHITECTURE
      </div>
      <div className="space-y-2.5">
        {STAGE_LABELS.map((item) => (
          <div
            key={item.code}
            className="flex items-center justify-between rounded-[8px] border border-line bg-surface px-3 py-2"
          >
            <span className="font-mono text-[11px] text-accent">{item.code}</span>
            <span className="text-[12px] font-medium text-ink">{item.label}</span>
          </div>
        ))}
      </div>
      <div className="font-mono text-[11px] text-ink-2">
        Deterministic Audit → Grounded Probe → Deployable Artifacts
      </div>
    </div>
  );
}

/**
 * Scroll-driven pipeline scene. The page owns the ScrollTrigger (it knows where the
 * steps are); this scene just renders the current progress, on demand.
 */
export function ScrollWorkflowScene({
  activeStep,
  progressRef,
  invalidateRef,
}: {
  activeStep: number;
  progressRef: MutableRefObject<number>;
  invalidateRef: MutableRefObject<(() => void) | null>;
}) {
  const palette = useScenePalette("light");
  const stage = STAGE_LABELS[activeStep] ?? STAGE_LABELS[0];

  return (
    <div className="relative h-[300px] w-full overflow-hidden rounded-[12px] border border-line bg-canvas shadow-quiet">
      <SceneShell
        camera={{ position: [4.2, 2.4, 5.8], fov: 36 }}
        frameloop="demand"
        backgroundColor={palette.bg}
        fallback={<ScrollWorkflowFallback />}
      >
        <InvalidateBridge invalidateRef={invalidateRef} />
        <WorkflowLayers progressRef={progressRef} />
      </SceneShell>

      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-2 border-t border-line/70 bg-surface/85 px-4 py-2 text-[12px] backdrop-blur-sm"
        aria-live="polite"
      >
        <span className="font-mono text-accent">{stage.code}</span>
        <span className="font-medium text-ink">{stage.label}</span>
      </div>
    </div>
  );
}
