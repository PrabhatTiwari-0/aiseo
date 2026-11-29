"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { InstrumentStage } from "@/components/three/InstrumentStage";
import { SceneShell } from "@/components/three/SceneShell";
import { ShaderBackground } from "@/components/three/ShaderBackground";
import { usePrefersReducedMotion, useScenePalette } from "@/components/three/useScenePalette";

const FRESNEL_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRESNEL_FRAGMENT = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uRimColor;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.4);
    vec3 color = mix(uBaseColor, uRimColor, fresnel * 0.72);
    gl_FragColor = vec4(color, 1.0);
  }
`;

function HeroSculpture({ reducedMotion }: { reducedMotion: boolean }) {
  const palette = useScenePalette("light");
  const groupRef = useRef<THREE.Group | null>(null);
  const ringARef = useRef<THREE.Mesh | null>(null);
  const ringBRef = useRef<THREE.Mesh | null>(null);
  const nodesRef = useRef<THREE.InstancedMesh | null>(null);
  const { pointer, invalidate } = useThree();

  const fresnelUniforms = useMemo(
    () => ({
      uBaseColor: { value: new THREE.Color("#EAECE5") },
      uRimColor: { value: new THREE.Color(palette.accent) },
    }),
    [palette.accent],
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const nodeOffsets = useMemo(
    () => [
      { radius: 2.15, speed: 0.35, phase: 0.4, tilt: 0.32 },
      { radius: 2.55, speed: -0.26, phase: 2.3, tilt: -0.42 },
      { radius: 1.85, speed: 0.42, phase: 4.1, tilt: 0.18 },
    ],
    [],
  );

  useEffect(() => {
    if (reducedMotion) invalidate();
  }, [reducedMotion, invalidate]);

  useFrame((state, delta) => {
    if (!groupRef.current) return;

    const targetRotX = reducedMotion ? 0.18 : pointer.y * 0.22 + 0.14;
    const targetRotY = reducedMotion
      ? 0.45
      : pointer.x * 0.34 + state.clock.elapsedTime * 0.12;

    groupRef.current.rotation.x = THREE.MathUtils.damp(
      groupRef.current.rotation.x,
      targetRotX,
      3.5,
      delta,
    );
    groupRef.current.rotation.y = THREE.MathUtils.damp(
      groupRef.current.rotation.y,
      targetRotY,
      3.5,
      delta,
    );

    if (ringARef.current) {
      ringARef.current.rotation.z = reducedMotion
        ? 0.4
        : state.clock.elapsedTime * 0.14;
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.z = reducedMotion
        ? -0.35
        : -state.clock.elapsedTime * 0.1;
    }

    if (nodesRef.current) {
      const t = reducedMotion ? 1.0 : state.clock.elapsedTime;
      nodeOffsets.forEach((n, idx) => {
        const angle = t * n.speed + n.phase;
        dummy.position.set(
          Math.cos(angle) * n.radius,
          Math.sin(angle * 0.8) * n.tilt * 1.4,
          Math.sin(angle) * n.radius,
        );
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        nodesRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      nodesRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <ShaderBackground
        colorA={palette.bg}
        colorB="#ECEEE7"
        accent={palette.accent}
        grain={0.015}
      />
      <InstrumentStage
        ringColor={palette.ringFloor}
        accentColor={palette.accent}
        radii={[2.2, 3.8]}
        position={[0, -2.1, 0]}
        ambientIntensity={0.95}
        keyIntensity={0.95}
      />

      <group ref={groupRef}>
        {/* Core matte Fresnel icosahedron */}
        <mesh>
          <icosahedronGeometry args={[1.18, 1]} />
          <shaderMaterial
            vertexShader={FRESNEL_VERTEX}
            fragmentShader={FRESNEL_FRAGMENT}
            uniforms={fresnelUniforms}
          />
        </mesh>

        {/* Crisp architectural wireframe cage */}
        <mesh scale={1.24}>
          <icosahedronGeometry args={[1, 1]} />
          <meshBasicMaterial
            color={palette.accent}
            wireframe
            transparent
            opacity={0.28}
          />
        </mesh>

        {/* Precision orbital rings */}
        <mesh ref={ringARef} rotation={[Math.PI / 2.6, 0.25, 0]}>
          <torusGeometry args={[2.15, 0.012, 12, 96]} />
          <meshBasicMaterial color={palette.accent} transparent opacity={0.55} />
        </mesh>

        <mesh ref={ringBRef} rotation={[-Math.PI / 3.1, -0.35, 0]}>
          <torusGeometry args={[2.55, 0.01, 12, 96]} />
          <meshBasicMaterial color={palette.muted} transparent opacity={0.45} />
        </mesh>

        {/* Instanced AI engine citation nodes */}
        <instancedMesh ref={nodesRef} args={[undefined, undefined, nodeOffsets.length]}>
          <sphereGeometry args={[0.075, 16, 16]} />
          <meshStandardMaterial color={palette.accentHover} roughness={0.3} metalness={0.2} />
        </instancedMesh>
      </group>
    </>
  );
}

export function HeroArtifactFallback() {
  return (
    <div className="flex h-full w-full flex-col justify-between bg-surface-2/60 p-5">
      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted">
        <span>CITATION TOPOLOGY</span>
        <span className="text-accent">3 ENGINES</span>
      </div>
      <div className="my-auto flex items-center justify-center">
        <svg viewBox="0 0 180 180" className="h-44 w-44 text-accent" aria-hidden="true">
          <circle cx="90" cy="90" r="68" fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" />
          <circle cx="90" cy="90" r="46" fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="3 4" />
          <polygon points="90,34 138,62 138,118 90,146 42,118 42,62" fill="#EAECE5" stroke="currentColor" strokeWidth="1.25" />
          <circle cx="154" cy="68" r="4" fill="currentColor" />
          <circle cx="38" cy="116" r="4" fill="currentColor" />
          <circle cx="116" cy="28" r="3.5" fill="#929790" />
        </svg>
      </div>
      <div className="flex items-center justify-between border-t border-line pt-3 font-mono text-[11px] text-ink-2">
        <span>Gemini · Perplexity · ChatGPT</span>
        <span className="text-success">Active</span>
      </div>
    </div>
  );
}

export function HeroArtifact() {
  const reducedMotion = usePrefersReducedMotion();
  const palette = useScenePalette("light");

  return (
    <div className="relative h-[320px] w-full overflow-hidden rounded-[12px] border border-line bg-surface shadow-quiet">
      <SceneShell
        camera={{ position: [0, 0.35, 6.2], fov: 38 }}
        frameloop={reducedMotion ? "demand" : "always"}
        backgroundColor={palette.bg}
        fallback={<HeroArtifactFallback />}
      >
        <HeroSculpture reducedMotion={reducedMotion} />
      </SceneShell>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between border-t border-line/70 bg-surface/80 px-4 py-2 font-mono text-[11px] text-ink-2 backdrop-blur-sm">
        <span>CONSENSUS LENS · 3 GROUNDED ENGINES</span>
        <span className="text-accent">INTERACTIVE</span>
      </div>
    </div>
  );
}
