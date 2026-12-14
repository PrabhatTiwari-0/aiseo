"use client";

// Building blocks of the answer orbit, used by the homepage HeroOrbit scene.

import { Line } from "@react-three/drei";
import { type ThreeEvent } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";

import { type ScenePalette } from "@/components/three/useScenePalette";
import {
  ABSENT_RADIUS,
  ENGINE_NAMES,
  INNER_RADIUS,
  RANK_RADII,
  polar,
  type OrbitAnswer,
  type OrbitDomain,
  type OrbitMarker,
  type OrbitModel,
  type Vec3,
} from "@/lib/answerOrbit";

export type Focus =
  | { kind: "answer"; probeIndex: number; marker?: OrbitMarker }
  | { kind: "domain"; domain: string }
  | null;

type Emphasis = "normal" | "focus" | "dim" | "hidden";

const truncate = (text: string, n: number) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);
const circlePoints = (radius: number, y: number, segments = 96): Vec3[] =>
  Array.from({ length: segments + 1 }, (_, i) => polar(radius, (i / segments) * Math.PI * 2, y));
const setCursor = (pointer: boolean) => {
  document.body.style.cursor = pointer ? "pointer" : "auto";
};

// ---------------------------------------------------------------------------------------
// Scene pieces
// ---------------------------------------------------------------------------------------

export function EngineLevel({ model, y, dim, palette }: { model: OrbitModel; y: number; dim: boolean; palette: ScenePalette }) {
  const rings = useMemo(() => RANK_RADII.map((r) => circlePoints(r, y)), [y]);
  const absentRing = useMemo(() => circlePoints(ABSENT_RADIUS, y), [y]);
  const dividers = useMemo(
    () =>
      model.questions.length > 1
        ? model.questions.map((q) => [
            polar(INNER_RADIUS, q.angle + model.sliceWidth / 2, y),
            polar(ABSENT_RADIUS, q.angle + model.sliceWidth / 2, y),
          ])
        : [],
    [model, y],
  );
  const opacity = dim ? 0.15 : 0.9;
  return (
    <group>
      {rings.map((points, i) => (
        <Line key={i} points={points} color={palette.ringFloor} lineWidth={1} transparent opacity={opacity} />
      ))}
      <Line points={absentRing} color={palette.error} lineWidth={1} transparent opacity={dim ? 0.08 : 0.35} dashed dashSize={0.6} gapSize={0.5} />
      {dividers.map((pts, i) => (
        <Line key={`d${i}`} points={pts} color={palette.border} lineWidth={1} transparent opacity={opacity} />
      ))}
    </group>
  );
}

export function AnswerSpoke({
  answer,
  palette,
  emphasis,
  onFocus,
  onSelect,
}: {
  answer: OrbitAnswer;
  palette: ScenePalette;
  emphasis: Emphasis;
  onFocus: (focus: Focus) => void;
  onSelect: (nodeId: string) => void;
}) {
  const interactive = emphasis !== "hidden";
  const opacity = emphasis === "hidden" ? 0.06 : emphasis === "dim" ? 0.22 : 1;
  const bind = (marker?: OrbitMarker) =>
    interactive
      ? {
          onPointerOver: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            setCursor(true);
            onFocus({ kind: "answer", probeIndex: answer.probeIndex, marker });
          },
          onPointerOut: () => {
            setCursor(false);
            onFocus(null);
          },
          onClick: (e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            onSelect(answer.nodeId);
          },
        }
      : {};

  return (
    <group>
      {/* Invisible wedge around the line: a generous hover/click target. */}
      <mesh position={[0, answer.y, 0]} rotation={[-Math.PI / 2, 0, 0]} {...bind()}>
        <ringGeometry args={[INNER_RADIUS, ABSENT_RADIUS + 0.8, 8, 1, answer.angle - 0.16, 0.32]} />
        <meshBasicMaterial transparent opacity={emphasis === "focus" ? 0.07 : 0} color={palette.accent} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Line
        points={[answer.spokeStart, answer.spokeEnd]}
        color={emphasis === "focus" ? palette.accent : palette.muted}
        lineWidth={emphasis === "focus" ? 2 : 1}
        transparent
        opacity={opacity * (emphasis === "focus" ? 1 : 0.55)}
      />
      {answer.markers.map((m) =>
        m.rank === null ? (
          <mesh key={m.key} position={m.position} rotation={[Math.PI / 2, 0, 0]} {...bind(m)}>
            <torusGeometry args={[0.62, 0.14, 12, 32]} />
            <meshStandardMaterial color={palette.error} transparent opacity={opacity} roughness={0.5} />
          </mesh>
        ) : (
          <mesh key={m.key} position={m.position} {...bind(m)}>
            <sphereGeometry args={[m.isTarget ? 0.62 : 0.42, 24, 24]} />
            <meshStandardMaterial
              color={m.isTarget ? palette.success : palette.muted}
              transparent
              opacity={opacity}
              roughness={0.45}
              metalness={0.1}
            />
          </mesh>
        ),
      )}
    </group>
  );
}

const domainSize = (d: OrbitDomain) => 0.42 + Math.min(0.6, d.count * 0.16);

export function DomainNode({
  domain,
  model,
  palette,
  emphasis,
  onFocus,
  onSelect,
}: {
  domain: OrbitDomain;
  model: OrbitModel;
  palette: ScenePalette;
  emphasis: Emphasis;
  onFocus: (focus: Focus) => void;
  onSelect: (nodeId: string) => void;
}) {
  const color = domain.tone === "lost" ? palette.warning : domain.tone === "won" ? palette.success : palette.muted;
  const links = useMemo(
    () =>
      domain.citedBy
        .map((i) => model.answers.find((a) => a.probeIndex === i))
        .filter((a): a is OrbitAnswer => Boolean(a))
        .map((a) => [domain.position, a.spokeEnd] as [Vec3, Vec3]),
    [domain, model],
  );
  return (
    <group>
      {links.map((pts, i) => (
        <Line
          key={i}
          points={pts}
          color={emphasis === "focus" ? color : palette.border}
          lineWidth={emphasis === "focus" ? 1.5 : 1}
          transparent
          opacity={emphasis === "focus" ? 0.9 : emphasis === "dim" ? 0.08 : 0.45}
        />
      ))}
      <mesh
        position={domain.position}
        onPointerOver={(e) => {
          e.stopPropagation();
          setCursor(true);
          onFocus({ kind: "domain", domain: domain.domain });
        }}
        onPointerOut={() => {
          setCursor(false);
          onFocus(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(domain.nodeId);
        }}
      >
        <octahedronGeometry args={[domainSize(domain), 0]} />
        <meshStandardMaterial color={color} transparent opacity={emphasis === "dim" ? 0.2 : 1} roughness={0.4} metalness={0.15} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------------------
// Camera
// ---------------------------------------------------------------------------------------

/** Moves the camera with GSAP for presets and tour steps (instant under reduced motion). */

export function describeFocus(focus: Focus, model: OrbitModel): { text: string; at: Vec3 } | null {
  if (!focus) return null;
  const brand = model.insights.brandName;
  if (focus.kind === "domain") {
    const d = model.domains.find((x) => x.domain === focus.domain);
    if (!d) return null;
    const lost = d.citedBy.filter((i) => model.answers.find((a) => a.probeIndex === i)?.mentioned === false).length;
    return {
      text: `${d.domain} was quoted in ${d.count} answer${d.count === 1 ? "" : "s"}${lost ? ` (${lost} where ${brand} is missing)` : ""}. Click for its links.`,
      at: [d.position[0], d.position[1] + 2.4, d.position[2]],
    };
  }
  const a = model.answers.find((x) => x.probeIndex === focus.probeIndex);
  if (!a) return null;
  const q = `“${truncate(a.question.prompt, 60)}”`;
  const engine = ENGINE_NAMES[a.engine];
  if (focus.marker) {
    const m = focus.marker;
    return {
      text: m.rank === null ? `${brand} was not mentioned by ${engine} for ${q}.` : `${m.brand} ranked #${m.rank} by ${engine} for ${q}.`,
      at: [m.position[0], m.position[1] + 2.6, m.position[2]],
    };
  }
  const you = a.mentioned ? (a.targetRank ? `${brand} #${a.targetRank}` : `${brand} mentioned`) : `${brand} not mentioned`;
  const at = polar(10, a.angle, a.y);
  return {
    text: `${engine} on ${q}: ${you}${a.winner && !a.mentioned ? `, ${a.winner} is #1` : ""}. Click to read it.`,
    at: [at[0], at[1] + 2.6, at[2]],
  };
}
