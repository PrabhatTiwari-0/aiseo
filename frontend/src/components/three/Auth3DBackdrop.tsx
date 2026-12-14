"use client";

import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

import { SceneShell } from "@/components/three/SceneShell";
import { usePrefersReducedMotion } from "@/components/three/useScenePalette";

interface OrbitSpec {
  radius: number;
  tiltX: number;
  tiltZ: number;
  speed: number;
  color: string;
  nodes: number[];
}

const ORBITS: OrbitSpec[] = [
  { radius: 2.35, tiltX: 0.95, tiltZ: 0.28, speed: 0.24, color: "#10B981", nodes: [0.4, 2.5, 4.6] },
  { radius: 3.25, tiltX: -0.78, tiltZ: 0.58, speed: -0.17, color: "#34D399", nodes: [1.1, 3.2, 5.1] },
  { radius: 4.15, tiltX: 0.42, tiltZ: -0.62, speed: 0.12, color: "#6EE7B7", nodes: [0.8, 2.9, 4.9] },
];

function ringPoints(radius: number, segments = 96): [number, number, number][] {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push([Math.cos(a) * radius, Math.sin(a) * radius, 0]);
  }
  return pts;
}

function OrbitRing({ spec, reduced }: { spec: OrbitSpec; reduced: boolean }) {
  const groupRef = useRef<THREE.Group | null>(null);
  const points = useMemo(() => ringPoints(spec.radius), [spec.radius]);

  useFrame((_, delta) => {
    if (reduced || !groupRef.current) return;
    groupRef.current.rotation.z += delta * spec.speed;
  });

  return (
    <group rotation={[spec.tiltX, 0.25, spec.tiltZ]}>
      <group ref={groupRef}>
        <Line points={points} color={spec.color} transparent opacity={0.38} lineWidth={1.25} />
        {spec.nodes.map((angle, idx) => {
          const x = Math.cos(angle) * spec.radius;
          const y = Math.sin(angle) * spec.radius;
          return (
            <group key={idx}>
              <Line
                points={[
                  [0, 0, 0],
                  [x, y, 0],
                ]}
                color={spec.color}
                transparent
                opacity={0.14}
                lineWidth={1}
              />
              <mesh position={[x, y, 0]}>
                <sphereGeometry args={[0.11, 16, 16]} />
                <meshStandardMaterial
                  color={spec.color}
                  emissive={spec.color}
                  emissiveIntensity={0.95}
                  roughness={0.2}
                />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

function CitationOrbitScene() {
  const reduced = usePrefersReducedMotion();
  const rigRef = useRef<THREE.Group | null>(null);
  const coreRef = useRef<THREE.Mesh | null>(null);
  const haloRef = useRef<THREE.Mesh | null>(null);

  useFrame((state, delta) => {
    if (reduced) return;
    if (coreRef.current) {
      coreRef.current.rotation.y += delta * 0.35;
      coreRef.current.rotation.x += delta * 0.16;
    }
    if (haloRef.current) {
      haloRef.current.rotation.z -= delta * 0.2;
    }
    if (rigRef.current) {
      const targetX = state.pointer.y * 0.22;
      const targetY = state.pointer.x * 0.28;
      // damp() uses frame time, so the tilt eases at the same speed on 60Hz and 120Hz screens.
      rigRef.current.rotation.x = THREE.MathUtils.damp(rigRef.current.rotation.x, targetX, 3.7, delta);
      rigRef.current.rotation.y = THREE.MathUtils.damp(rigRef.current.rotation.y, targetY, 3.7, delta);
    }
  });

  return (
    <>
      <ambientLight intensity={0.5} />
      <pointLight position={[4, 5, 6]} intensity={28} color="#34D399" />
      <pointLight position={[-5, -4, 4]} intensity={14} color="#059669" />

      <group ref={rigRef} position={[0, 0.2, 0]}>
        {/* Central Optic lens wireframe crystal */}
        <mesh ref={coreRef}>
          <icosahedronGeometry args={[1.05, 1]} />
          <meshStandardMaterial
            color="#047857"
            emissive="#10B981"
            emissiveIntensity={0.55}
            wireframe
          />
        </mesh>

        {/* Inner glowing lens torus */}
        <mesh ref={haloRef} rotation={[Math.PI / 3, 0.2, 0]}>
          <torusGeometry args={[1.45, 0.035, 16, 64]} />
          <meshStandardMaterial
            color="#34D399"
            emissive="#10B981"
            emissiveIntensity={0.8}
          />
        </mesh>

        {ORBITS.map((spec, idx) => (
          <OrbitRing key={idx} spec={spec} reduced={reduced} />
        ))}
      </group>
    </>
  );
}

export function Auth3DFallback() {
  return (
    <div
      aria-hidden
      className="h-full w-full bg-[radial-gradient(circle_at_50%_40%,rgba(16,185,129,0.22),transparent_62%),radial-gradient(circle_at_20%_80%,rgba(5,150,105,0.14),transparent_55%)]"
    />
  );
}

export function Auth3DBackdrop() {
  return (
    <div aria-hidden className="pointer-events-auto absolute inset-0 overflow-hidden bg-[#090D0B]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(16,185,129,0.16),transparent_62%)]" />
      <SceneShell
        frameloop="always"
        camera={{ position: [0, 0, 9.2], fov: 42 }}
        backgroundColor="#090D0B"
        fallback={<Auth3DFallback />}
      >
        <CitationOrbitScene />
      </SceneShell>
    </div>
  );
}
