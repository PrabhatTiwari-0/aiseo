"use client";

import * as THREE from "three";

export interface InstrumentStageProps {
  ringColor: string;
  accentColor: string;
  radii?: number[];
  position?: [number, number, number];
  ambientIntensity?: number;
  keyIntensity?: number;
}

/**
 * Precision polar stage and restrained studio lighting rig shared across
 * Quiet Intelligence 3D scenes.
 */
export function InstrumentStage({
  ringColor,
  accentColor,
  radii = [4, 8, 12],
  position = [0, -3.2, 0],
  ambientIntensity = 0.85,
  keyIntensity = 1.05,
}: InstrumentStageProps) {
  return (
    <>
      <ambientLight intensity={ambientIntensity} />
      <directionalLight position={[8, 12, 10]} intensity={keyIntensity} color="#FFFFFF" />
      <directionalLight position={[-8, -6, -8]} intensity={0.35} color={accentColor} />

      <group position={position} rotation={[-Math.PI / 2, 0, 0]}>
        {radii.map((radius) => (
          <mesh key={radius}>
            <ringGeometry args={[radius - 0.025, radius, 96]} />
            <meshBasicMaterial
              color={ringColor}
              transparent
              opacity={0.78}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
        <mesh>
          <ringGeometry args={[0.08, 0.14, 32]} />
          <meshBasicMaterial
            color={accentColor}
            transparent
            opacity={0.6}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </>
  );
}
