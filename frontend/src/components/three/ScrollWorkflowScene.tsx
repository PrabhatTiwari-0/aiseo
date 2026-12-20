"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { type MutableRefObject, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { InstrumentStage } from "@/components/three/InstrumentStage";
import { SceneShell } from "@/components/three/SceneShell";
import { ScrollWorkflowFallback, STAGE_LABELS } from "@/components/three/ScrollWorkflowFallback";
import { useScenePalette } from "@/components/three/useScenePalette";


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

function WorkflowLayers({
  progressRef,
  activeStep,
}: {
  progressRef: MutableRefObject<number>;
  activeStep: number;
}) {
  const palette = useScenePalette();
  const groupRef = useRef<THREE.Group | null>(null);
  const layerRefs = useRef<(THREE.Group | null)[]>([]);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const { camera } = useThree();

  const slabSpecs = useMemo(
    () => [
      // Night Market lights: an unread layer stays unlit (grey edge); amber = needs work; emerald = readable.
      { color: "#0E1526", edge: "#4B566C", w: 3.4, d: 2.2 },
      { color: "#101829", edge: "#34D399", w: 3.2, d: 2.05 },
      { color: "#121A2B", edge: "#FFB547", w: 3.0, d: 1.9 },
      { color: "#141D30", edge: "#34D399", w: 2.8, d: 1.75 },
      { color: "#132A2A", edge: "#34D399", w: 2.6, d: 1.6 },
    ],
    [],
  );

  useFrame(() => {
    const p = progressRef.current;

    if (groupRef.current) {
      // Smooth isometric flyover rotation across scroll
      groupRef.current.rotation.y = THREE.MathUtils.lerp(-0.55, 0.35, p);
      groupRef.current.rotation.x = THREE.MathUtils.lerp(0.08, -0.04, p);
    }

    // Spread the 5 architectural layers apart on scroll, rising the active tier
    const spread = Math.sin(p * Math.PI) * 0.48 + 0.42;
    layerRefs.current.forEach((grp, i) => {
      if (!grp) return;
      const isFocused = Math.min(4, activeStep * 2) === i;
      grp.position.y = (i - 2) * spread + (isFocused ? 0.14 : 0);
      grp.position.x = (i - 2) * (1 - p) * 0.12;
      grp.rotation.z = (i - 2) * (1 - p) * 0.035;
    });

    if (ringRef.current) {
      const s = THREE.MathUtils.lerp(0.85, 1.32, p);
      ringRef.current.scale.setScalar(s);
    }

    // Isometric flyover camera glide
    camera.position.x = THREE.MathUtils.lerp(4.6, 3.8, p);
    camera.position.y = THREE.MathUtils.lerp(2.5, 3.3, p);
    camera.position.z = THREE.MathUtils.lerp(6.0, 5.2, p);
    camera.lookAt(0, 0, 0);
  });

  return (
    <>
      <InstrumentStage
        ringColor={palette.ringFloor}
        accentColor={palette.accent}
        radii={[2.6, 4.6]}
        position={[0, -2.35, 0]}
        ambientIntensity={0.65}
        keyIntensity={1.25}
      />

      <group ref={groupRef}>
        {slabSpecs.map((spec, idx) => (
          <group
            key={idx}
            ref={(el) => {
              layerRefs.current[idx] = el;
            }}
            position={[0, (idx - 2) * 0.45, 0]}
          >
            <mesh>
              <boxGeometry args={[spec.w, 0.12, spec.d]} />
              <meshStandardMaterial
                color={spec.color}
                roughness={0.32}
                metalness={0.28}
              />
            </mesh>
            <mesh position={[0, 0.065, 0]}>
              <boxGeometry args={[spec.w + 0.02, 0.015, spec.d + 0.02]} />
              <meshBasicMaterial color={spec.edge} transparent opacity={0.85} />
            </mesh>
          </group>
        ))}

        <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.55, 0.014, 12, 96]} />
          <meshBasicMaterial color={palette.accent} transparent opacity={0.55} />
        </mesh>
      </group>
    </>
  );
}

/**
 * Scroll-driven isometric flyover scene. The page owns the ScrollTrigger;
 * this scene renders the 5-layer architectural stack on demand.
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
  const palette = useScenePalette();
  const stage = STAGE_LABELS[activeStep] ?? STAGE_LABELS[0];

  return (
    <div className="glass relative h-[320px] w-full overflow-hidden rounded-[16px]">
      <SceneShell
        camera={{ position: [4.6, 2.5, 6.0], fov: 36 }}
        frameloop="demand"
        backgroundColor={palette.bg}
        fallback={<ScrollWorkflowFallback />}
        label="Illustration: five stacked layers that spread apart as you scroll through the three workflow steps."
      >
        <InvalidateBridge invalidateRef={invalidateRef} />
        <WorkflowLayers progressRef={progressRef} activeStep={activeStep} />
      </SceneShell>

      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-2 border-t border-[#222722] bg-[#121512]/90 px-4 py-2.5 text-[12px] backdrop-blur-sm"
        aria-live="polite"
      >
        <span className="font-medium tabular-nums text-[#10B981]">{stage.code}</span>
        <span className="font-medium text-[#F4F5F4]">{stage.label}</span>
      </div>
    </div>
  );
}
