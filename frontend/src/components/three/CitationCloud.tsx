"use client";

import { useThree } from "@react-three/fiber";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { SceneShell } from "@/components/three/SceneShell";
import { usePrefersReducedMotion, useScenePalette } from "@/components/three/useScenePalette";

gsap.registerPlugin(ScrollTrigger);

function sampleWordTargets(count: number): Float32Array {
  const out = new Float32Array(count * 3);
  if (typeof document === "undefined") return out;

  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 120;
  const ctx = canvas.getContext("2d");
  if (!ctx) return out;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 76px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("YourBrand", canvas.width / 2, canvas.height / 2);

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const lit: Array<[number, number]> = [];
  for (let y = 0; y < canvas.height; y += 2) {
    for (let x = 0; x < canvas.width; x += 2) {
      if (img[(y * canvas.width + x) * 4] > 128) {
        lit.push([(x - canvas.width / 2) * 0.036, (canvas.height / 2 - y) * 0.036]);
      }
    }
  }

  for (let i = 0; i < count; i++) {
    const pt = lit.length ? lit[(i * 7) % lit.length] : [0, 0];
    out[i * 3] = pt[0] + (((i * 13) % 10) - 5) * 0.008;
    out[i * 3 + 1] = pt[1] + (((i * 17) % 10) - 5) * 0.008;
    out[i * 3 + 2] = (((i * 29) % 20) - 10) * 0.012;
  }
  return out;
}

function buildClusterStarts(count: number): Float32Array {
  const out = new Float32Array(count * 3);
  const centers: Array<[number, number]> = [
    [-4.6, 0.7],
    [0.0, -0.9],
    [4.6, 0.7],
  ];
  for (let i = 0; i < count; i++) {
    const [cx, cy] = centers[i % 3];
    const angle = ((i * 137.5) % 360) * (Math.PI / 180);
    const radius = 0.25 + ((i * 41) % 100) / 65;
    out[i * 3] = cx + Math.cos(angle) * radius;
    out[i * 3 + 1] = cy + Math.sin(angle) * radius * 0.75;
    out[i * 3 + 2] = (((i * 19) % 100) / 100 - 0.5) * 1.4;
  }
  return out;
}

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 aTarget;
  uniform float uProgress;
  uniform vec2 uPointer;
  uniform float uRepel;
  varying float vProgress;

  void main() {
    float t = smoothstep(0.0, 1.0, uProgress);
    vec3 pos = mix(position, aTarget, t);
    float swirl = sin(t * 3.14159265) * 0.65;
    pos.z += swirl * sin(position.x * 1.3);

    vec2 delta = pos.xy - uPointer;
    float dist = length(delta);
    if (uRepel > 0.01 && dist < 1.35 && dist > 0.001) {
      float push = (1.0 - dist / 1.35) * 0.85 * uRepel;
      pos.xy += normalize(delta) * push;
    }

    vProgress = t;
    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = mix(3.2, 4.0, t);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uMuted;
  uniform vec3 uAccent;
  varying float vProgress;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    if (dot(c, c) > 0.25) discard;
    vec3 col = mix(uMuted, uAccent, vProgress);
    gl_FragColor = vec4(col, 0.92);
  }
`;

function CloudPoints({
  progressRef,
  pointerRef,
  invalidateRef,
}: {
  progressRef: React.MutableRefObject<{ value: number }>;
  pointerRef: React.MutableRefObject<{ x: number; y: number; active: number }>;
  invalidateRef: React.MutableRefObject<(() => void) | null>;
}) {
  const { invalidate, viewport } = useThree();
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const palette = useScenePalette("light");
  const count = typeof window !== "undefined" && window.innerWidth < 768 ? 1200 : 2500;

  useEffect(() => {
    invalidateRef.current = invalidate;
    invalidate();
    return () => {
      invalidateRef.current = null;
    };
  }, [invalidate, invalidateRef]);

  const { starts, targets } = useMemo(
    () => ({
      starts: buildClusterStarts(count),
      targets: sampleWordTargets(count),
    }),
    [count],
  );

  const uniforms = useMemo(
    () => ({
      uProgress: { value: progressRef.current.value },
      uPointer: { value: new THREE.Vector2(99, 99) },
      uRepel: { value: 0 },
      uMuted: { value: new THREE.Color(palette.muted) },
      uAccent: { value: new THREE.Color(palette.accent).lerp(new THREE.Color("#10B981"), 0.28) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [palette.muted, palette.accent],
  );

  // Sync uniforms cleanly on every demand-rendered frame
  useEffect(() => {
    if (!matRef.current) return;
    matRef.current.uniforms.uProgress.value = progressRef.current.value;
    matRef.current.uniforms.uPointer.value.set(
      pointerRef.current.x * (viewport.width / 2),
      pointerRef.current.y * (viewport.height / 2),
    );
    matRef.current.uniforms.uRepel.value = pointerRef.current.active;
  });

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[starts, 3]} />
        <bufferAttribute attach="attributes-aTarget" args={[targets, 3]} />
      </bufferGeometry>
      <shaderMaterial
        ref={(m) => {
          matRef.current = m;
          if (m) {
            m.uniforms.uProgress.value = progressRef.current.value;
            m.uniforms.uPointer.value.set(
              pointerRef.current.x * (viewport.width / 2),
              pointerRef.current.y * (viewport.height / 2),
            );
            m.uniforms.uRepel.value = pointerRef.current.active;
          }
        }}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </points>
  );
}

export function CitationCloudFallback() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-canvas px-4">
      <div className="font-mono text-[28px] font-bold tracking-[0.14em] text-accent sm:text-[36px]">
        YourBrand
      </div>
      <div className="flex gap-4 font-mono text-[10px] text-muted">
        <span>Competitor A</span>
        <span>→</span>
        <span className="text-accent">Shortlist</span>
      </div>
    </div>
  );
}

export function CitationCloud() {
  const reducedMotion = usePrefersReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef({ value: reducedMotion ? 1 : 0 });
  const pointerRef = useRef({ x: 0, y: 0, active: 0 });
  const invalidateRef = useRef<(() => void) | null>(null);
  const [formed, setFormed] = useState(reducedMotion);
  const palette = useScenePalette("light");

  useEffect(() => {
    if (reducedMotion || !containerRef.current) {
      progressRef.current.value = 1;
      setFormed(true);
      invalidateRef.current?.();
      return;
    }
    const ctx = gsap.context(() => {
      gsap.to(progressRef.current, {
        value: 1,
        duration: 1.6,
        ease: "power3.out",
        immediateRender: false,
        scrollTrigger: {
          trigger: containerRef.current,
          start: "top 80%",
          once: true,
        },
        onUpdate: () => {
          if (progressRef.current.value > 0.92) setFormed(true);
          invalidateRef.current?.();
        },
        onComplete: () => {
          setFormed(true);
          invalidateRef.current?.();
        },
      });
    }, containerRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  if (reducedMotion) {
    return (
      <div className="h-[190px] w-full overflow-hidden rounded-[12px] border border-line bg-canvas">
        <CitationCloudFallback />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current = {
          x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
          y: -(((e.clientY - rect.top) / rect.height) * 2 - 1),
          active: 1,
        };
        invalidateRef.current?.();
      }}
      onPointerLeave={() => {
        pointerRef.current.active = 0;
        invalidateRef.current?.();
      }}
      className="relative h-[190px] w-full overflow-hidden rounded-[12px] border border-line bg-canvas"
    >
      <SceneShell
        camera={{ position: [0, 0, 8.2], fov: 38 }}
        frameloop="demand"
        backgroundColor={palette.bg}
        fallback={<CitationCloudFallback />}
      >
        <CloudPoints
          progressRef={progressRef}
          pointerRef={pointerRef}
          invalidateRef={invalidateRef}
        />
      </SceneShell>
      {!formed && (
        <div className="pointer-events-none absolute inset-0 font-mono text-[10px] text-muted">
          <span className="absolute left-[12%] top-[68%]">Competitor A</span>
          <span className="absolute bottom-[14%] left-1/2 -translate-x-1/2">Competitor B</span>
          <span className="absolute right-[12%] top-[68%]">Competitor C</span>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-4 bottom-2 flex justify-between font-mono text-[10px] text-muted">
        <span>{formed ? "YourBrand · shortlisted" : "Scattered mentions"}</span>
        <span className="text-accent">Move cursor to scatter</span>
      </div>
    </div>
  );
}
