"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uAccent;
  uniform float uGrain;
  uniform float uProgress;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    float diag = smoothstep(0.0, 1.0, vUv.x * 0.65 + vUv.y * 0.35);
    vec3 base = mix(uColorA, uColorB, diag);

    // Subtle radial sage glow anchored off-center for Quiet Intelligence depth
    vec2 center = vec2(0.72 - uProgress * 0.12, 0.45);
    float dist = distance(vUv, center);
    float halo = smoothstep(0.75, 0.0, dist) * 0.08;
    base = mix(base, uAccent, halo);

    // Architectural micro-grain
    float noise = (hash(vUv * 512.0) - 0.5) * uGrain;
    gl_FragColor = vec4(base + noise, 1.0);
  }
`;

export interface ShaderBackgroundProps {
  colorA?: string;
  colorB?: string;
  accent?: string;
  grain?: number;
  progress?: number;
  scale?: [number, number, number];
  position?: [number, number, number];
}

/**
 * Matte architectural GLSL backdrop with subtle UV gradient and micro-grain.
 */
export function ShaderBackground({
  colorA = "#F7F7F4",
  colorB = "#EFEFE9",
  accent = "#687B69",
  grain = 0.018,
  progress = 0,
  scale = [26, 16, 1],
  position = [0, 0, -6],
}: ShaderBackgroundProps) {
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const { invalidate } = useThree();

  const uniforms = useMemo(
    () => ({
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uAccent: { value: new THREE.Color(accent) },
      uGrain: { value: grain },
      uProgress: { value: progress },
    }),
    [],
  );

  useEffect(() => {
    if (!materialRef.current) return;
    materialRef.current.uniforms.uColorA.value.set(colorA);
    materialRef.current.uniforms.uColorB.value.set(colorB);
    materialRef.current.uniforms.uAccent.value.set(accent);
    materialRef.current.uniforms.uGrain.value = grain;
    materialRef.current.uniforms.uProgress.value = progress;
    invalidate();
  }, [colorA, colorB, accent, grain, progress, invalidate]);

  useFrame(() => {
    if (materialRef.current) {
      materialRef.current.uniforms.uProgress.value = THREE.MathUtils.lerp(
        materialRef.current.uniforms.uProgress.value,
        progress,
        0.15,
      );
    }
  });

  useEffect(() => {
    return () => {
      materialRef.current?.dispose();
    };
  }, []);

  return (
    <mesh position={position} scale={scale}>
      <planeGeometry args={[1, 1, 1, 1]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        depthWrite={false}
      />
    </mesh>
  );
}
