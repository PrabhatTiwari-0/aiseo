"use client";

import { useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { InstrumentStage } from "@/components/three/InstrumentStage";
import { SceneShell } from "@/components/three/SceneShell";
import { usePrefersReducedMotion, useScenePalette } from "@/components/three/useScenePalette";

gsap.registerPlugin(ScrollTrigger);

const STAGE_LABELS = [
  { code: "01 // CRAWL", label: "HTML & Bot Access" },
  { code: "02 // PROBE", label: "Grounded AI Consensus" },
  { code: "03 // FIX", label: "Schema & /llms.txt" },
];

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

export function ScrollWorkflowScene({
  triggerSelector = "#how-it-works",
}: {
  triggerSelector?: string;
}) {
  const progressRef = useRef(0);
  const [activeStage, setActiveStage] = useState(0);
  const reducedMotion = usePrefersReducedMotion();
  const palette = useScenePalette("light");
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (reducedMotion) return;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: triggerSelector,
        start: "top 75%",
        end: "bottom 35%",
        scrub: true,
        onUpdate: (self) => {
          progressRef.current = self.progress;
          const idx = self.progress < 0.34 ? 0 : self.progress < 0.68 ? 1 : 2;
          setActiveStage(idx);
        },
      });
    }, containerRef);

    return () => ctx.revert();
  }, [triggerSelector, reducedMotion]);

  const stage = STAGE_LABELS[activeStage] ?? STAGE_LABELS[0];

  return (
    <div
      ref={containerRef}
      className="relative h-[260px] w-full overflow-hidden rounded-[12px] border border-line bg-canvas shadow-quiet"
    >
      <SceneShell
        camera={{ position: [4.2, 2.4, 5.8], fov: 36 }}
        frameloop={reducedMotion ? "demand" : "always"}
        backgroundColor={palette.bg}
        fallback={<ScrollWorkflowFallback />}
      >
        <WorkflowLayers progressRef={progressRef} />
      </SceneShell>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between border-t border-line/70 bg-surface/85 px-4 py-2 font-mono text-[11px] backdrop-blur-sm">
        <span className="text-accent">{stage.code}</span>
        <span className="text-ink">{stage.label}</span>
      </div>
    </div>
  );
}
