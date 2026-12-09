"use client";

import { Line, OrbitControls } from "@react-three/drei";
import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { OrbitGuide } from "@/components/hud/OrbitGuide";
import { LabelLayer, LabelProjector, type LabelRefs, type ProjectedLabel, useLabelRefs } from "@/components/three/SceneLabels";
import { SceneShell } from "@/components/three/SceneShell";
import { usePrefersReducedMotion, useScenePalette, type ScenePalette } from "@/components/three/useScenePalette";
import {
  ABSENT_RADIUS,
  ENGINE_NAMES,
  INNER_RADIUS,
  RANK_RADII,
  buildOrbitModel,
  buildTourSteps,
  polar,
  type OrbitAnswer,
  type OrbitDomain,
  type OrbitMarker,
  type OrbitModel,
  type TourStep,
  type Vec3,
} from "@/lib/answerOrbit";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { ScanReport } from "@/types/aiseo";

export type Focus =
  | { kind: "answer"; probeIndex: number; marker?: OrbitMarker }
  | { kind: "domain"; domain: string }
  | null;

type Emphasis = "normal" | "focus" | "dim" | "hidden";

/** A label pinned to a 3D point; converted to a ProjectedLabel for the shared layer. */
interface SceneLabel {
  id: string;
  at: Vec3;
  text: string;
  variant: "question" | "rank" | "rankAbsent" | "engine" | "domain" | "brand" | "brandYou" | "brandMissing" | "tooltip";
}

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
function CameraDirector({ model, steps }: { model: OrbitModel; steps: TourStep[] }) {
  const { camera, controls, size, invalidate } = useThree();
  const reducedMotion = usePrefersReducedMotion();
  const tourStep = useAiseoStore((s) => s.orbitTourStep);
  const cameraPreset = useAiseoStore((s) => s.cameraPreset);
  const cameraPresetTick = useAiseoStore((s) => s.cameraPresetTick);
  const pullBackRevealTick = useAiseoStore((s) => s.pullBackRevealTick);
  const tween = useRef<gsap.core.Tween | null>(null);

  // Distance at which the whole orbit (plus its outer labels) fits the canvas.
  const fitDistance = useMemo(() => {
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 40;
    const aspect = size.width / Math.max(size.height, 1);
    return ((model.radius + 3) / Math.tan(THREE.MathUtils.degToRad(fov / 2))) / Math.min(1, aspect);
  }, [camera, size, model.radius]);

  const frame = (view: TourStep["view"]) => {
    if (view === "top") return { position: new THREE.Vector3(0, fitDistance, 0.01), target: new THREE.Vector3(0, 0, 0) };
    if (view === "iso") {
      return {
        position: new THREE.Vector3(0, 0.72, 1).normalize().multiplyScalar(fitDistance),
        target: new THREE.Vector3(0, -1, 0),
      };
    }
    const target = new THREE.Vector3(...view.focus);
    return { position: target.clone().add(new THREE.Vector3(0, 0.85, 1).normalize().multiplyScalar(view.distance)), target };
  };

  const move = (view: TourStep["view"], instant = false) => {
    const ctrl = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    const goal = frame(view);
    tween.current?.kill();
    if (instant || reducedMotion || !ctrl) {
      camera.position.copy(goal.position);
      ctrl?.target.copy(goal.target);
      ctrl?.update();
      camera.lookAt(goal.target);
      invalidate();
      return;
    }
    const p = { px: camera.position.x, py: camera.position.y, pz: camera.position.z, tx: ctrl.target.x, ty: ctrl.target.y, tz: ctrl.target.z };
    tween.current = gsap.to(p, {
      px: goal.position.x,
      py: goal.position.y,
      pz: goal.position.z,
      tx: goal.target.x,
      ty: goal.target.y,
      tz: goal.target.z,
      duration: 1.1,
      ease: "power2.inOut",
      onUpdate: () => {
        camera.position.set(p.px, p.py, p.pz);
        ctrl.target.set(p.tx, p.ty, p.tz);
        ctrl.update();
        invalidate();
      },
    });
  };

  const framed = useRef(false);
  useEffect(() => {
    if (framed.current || !controls || size.width === 0) return;
    framed.current = true;
    move("iso", true);
  }, [controls, size.width]);

  useEffect(() => {
    if (cameraPresetTick > 0) move(cameraPreset === "top" ? "top" : "iso");
  }, [cameraPresetTick]);

  // Scan-complete pull-back reveal: start close on the core, then dolly out to full orbit (skippable).
  useEffect(() => {
    if (pullBackRevealTick === 0 || !controls || size.width === 0) return;
    if (reducedMotion) {
      move("iso", true);
      return;
    }
    const ctrl = controls as unknown as { target: THREE.Vector3; update: () => void };
    const goal = frame("iso");
    const closePos = goal.position.clone().multiplyScalar(0.32);
    camera.position.copy(closePos);
    ctrl.target.set(0, 0, 0);
    ctrl.update();
    invalidate();

    tween.current?.kill();
    const p = { px: closePos.x, py: closePos.y, pz: closePos.z, tx: 0, ty: 0, tz: 0 };
    const tw = gsap.to(p, {
      px: goal.position.x,
      py: goal.position.y,
      pz: goal.position.z,
      tx: goal.target.x,
      ty: goal.target.y,
      tz: goal.target.z,
      duration: 1.4,
      delay: 0.35,
      ease: "power3.out",
      immediateRender: false,
      onUpdate: () => {
        camera.position.set(p.px, p.py, p.pz);
        ctrl.target.set(p.tx, p.ty, p.tz);
        ctrl.update();
        invalidate();
      },
    });
    tween.current = tw;

    const skip = () => {
      tw.progress(1);
    };
    window.addEventListener("pointerdown", skip, { once: true });
    window.addEventListener("keydown", skip, { once: true });
    return () => {
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
      tw.kill();
    };
  }, [pullBackRevealTick]);

  useEffect(() => {
    if (tourStep !== null && steps[tourStep]) move(steps[tourStep].view);
  }, [tourStep, steps]);

  useEffect(() => () => void tween.current?.kill(), []);
  return null;
}

// ---------------------------------------------------------------------------------------
// Label styles (rendering is shared: see SceneLabels.tsx)
// ---------------------------------------------------------------------------------------

const LABEL_CLASS: Record<SceneLabel["variant"], string> = {
  question:
    "w-[120px] rounded-[6px] border border-line bg-surface/90 px-1.5 py-0.5 text-center text-[10px] leading-snug text-ink shadow-quiet backdrop-blur-sm sm:w-[170px] sm:px-2 sm:py-1 sm:text-[11px]",
  rank: "whitespace-nowrap font-mono text-[10px] text-muted",
  rankAbsent: "whitespace-nowrap font-mono text-[10px] text-error",
  engine: "whitespace-nowrap rounded-[4px] border border-line bg-surface/90 px-1.5 py-0.5 text-[10px] font-medium text-ink-2",
  domain: "whitespace-nowrap rounded-[4px] bg-surface/85 px-1.5 py-0.5 font-mono text-[10px] text-ink-2 backdrop-blur-sm",
  brand: "whitespace-nowrap rounded-[4px] bg-surface/90 px-1.5 py-0.5 text-[11px] font-medium text-ink shadow-quiet",
  brandYou: "whitespace-nowrap rounded-[4px] bg-success px-1.5 py-0.5 text-[11px] font-semibold text-accent-fg shadow-quiet",
  brandMissing: "whitespace-nowrap rounded-[4px] border border-error/50 bg-surface/90 px-1.5 py-0.5 text-[11px] font-medium text-error shadow-quiet",
  tooltip:
    "w-max max-w-[260px] rounded-[8px] border border-line bg-surface px-2.5 py-1.5 text-[12px] leading-snug text-ink shadow-quiet-lg",
};

// ---------------------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------------------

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

function buildLabels(model: OrbitModel, active: Focus, hover: Focus, engineFilter: string): SceneLabel[] {
  const labels: SceneLabel[] = [];
  const topY = model.topY;

  for (const q of model.questions) {
    labels.push({ id: `q${q.index}`, variant: "question", at: polar(ABSENT_RADIUS + 2.6, q.angle, topY + 1.4), text: `Q${q.index + 1} · ${truncate(q.prompt, 52)}` });
  }
  const ranks: Array<[number, string, SceneLabel["variant"]]> = [
    [RANK_RADII[0], "#1", "rank"],
    [RANK_RADII[1], "#2", "rank"],
    [RANK_RADII[2], "#3", "rank"],
    [RANK_RADII[3], "#4+", "rank"],
    [ABSENT_RADIUS, "not mentioned", "rankAbsent"],
  ];
  for (const [r, text, variant] of ranks) {
    labels.push({ id: `r${text}`, variant, at: polar(r, model.axisAngle, topY + 0.4), text });
  }
  if (model.engines.length > 1) {
    // Levels are separated by height, so their labels separate in angled views; the
    // projector hides them when looking straight down, where the levels coincide.
    model.engines.forEach((e) => {
      labels.push({ id: `e${e.engine}`, variant: "engine", at: polar(ABSENT_RADIUS + 1.6, model.axisAngle - 0.2, e.y), text: ENGINE_NAMES[e.engine] });
    });
  }

  const focusDomain = active?.kind === "domain" ? active.domain : null;
  const focusAnswer = active?.kind === "answer" ? active.probeIndex : null;
  model.domains.forEach((d, i) => {
    const related = focusDomain === d.domain || (focusAnswer !== null && d.citedBy.includes(focusAnswer));
    if (i < 3 || related) {
      labels.push({ id: `d${d.domain}`, variant: "domain", at: [d.position[0], d.position[1] + domainSize(d) + 0.9, d.position[2]], text: d.domain });
    }
  });

  // Name every brand on the answer being discussed (hover, selection or tour step).
  if (focusAnswer !== null) {
    const a = model.answers.find((x) => x.probeIndex === focusAnswer);
    if (a && (engineFilter === "all" || a.engine === engineFilter)) {
      for (const m of a.markers) {
        labels.push({
          id: `m${m.key}`,
          variant: m.rank === null ? "brandMissing" : m.isTarget ? "brandYou" : "brand",
          at: [m.position[0], m.position[1] + 1.15, m.position[2]],
          text: m.rank === null ? `${m.brand}: not mentioned` : `#${m.rank} ${m.brand}`,
        });
      }
    }
  }

  const tip = describeFocus(hover, model);
  if (tip) labels.push({ id: "tooltip", variant: "tooltip", at: tip.at, text: tip.text });
  return labels;
}

function toProjected(labels: SceneLabel[]): ProjectedLabel[] {
  return labels.map((label) => ({
    id: label.id,
    at: label.at,
    content: label.text,
    className: `${LABEL_CLASS[label.variant]}${label.variant === "tooltip" ? " z-10" : ""}`,
    hideWhenTopDown: label.variant === "engine",
  }));
}

function OrbitPointCloud({ radius, color }: { radius: number; color: string }) {
  const pointsRef = useRef<THREE.Points | null>(null);
  const positions = useMemo(() => {
    const count = 260;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 7) * 0.13;
      const r = radius * (0.65 + ((i * 37) % 100) / 140);
      const y = (((i * 53) % 100) / 100 - 0.5) * 14;
      arr[i * 3] = Math.cos(angle) * r;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = Math.sin(angle) * r;
    }
    return arr;
  }, [radius]);

  useFrame((_, delta) => {
    if (pointsRef.current) {
      pointsRef.current.rotation.y += delta * 0.04;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={0.35} transparent opacity={0.45} sizeAttenuation />
    </points>
  );
}

function OrbitScene({
  model,
  steps,
  active,
  engineFilter,
  labels,
  labelRefs,
  onFocus,
}: {
  model: OrbitModel;
  steps: TourStep[];
  active: Focus;
  engineFilter: string;
  labels: ProjectedLabel[];
  labelRefs: LabelRefs;
  onFocus: (focus: Focus) => void;
}) {
  const palette = useScenePalette();
  const setSelectedNodeId = useAiseoStore((s) => s.setSelectedNodeId);

  const answerEmphasis = (a: OrbitAnswer): Emphasis => {
    if (engineFilter !== "all" && a.engine !== engineFilter) return "hidden";
    if (!active) return "normal";
    if (active.kind === "answer") return active.probeIndex === a.probeIndex ? "focus" : "dim";
    return model.domains.find((x) => x.domain === active.domain)?.citedBy.includes(a.probeIndex) ? "focus" : "dim";
  };
  const domainEmphasis = (d: OrbitDomain): Emphasis => {
    if (!active) return "normal";
    if (active.kind === "domain") return active.domain === d.domain ? "focus" : "dim";
    return d.citedBy.includes(active.probeIndex) ? "focus" : "dim";
  };

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[12, 24, 16]} intensity={1.1} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={12} maxDistance={160} />
      <CameraDirector model={model} steps={steps} />
      <LabelProjector labels={labels} refs={labelRefs} />
      <OrbitPointCloud radius={model.radius} color={palette.accent} />

      {model.engines.map((e) => (
        <EngineLevel key={e.engine} model={model} y={e.y} dim={engineFilter !== "all" && engineFilter !== e.engine} palette={palette} />
      ))}
      {model.answers.map((a) => (
        <AnswerSpoke key={a.probeIndex} answer={a} palette={palette} emphasis={answerEmphasis(a)} onFocus={onFocus} onSelect={setSelectedNodeId} />
      ))}
      {model.domains.map((d) => (
        <DomainNode key={d.domain} domain={d} model={model} palette={palette} emphasis={domainEmphasis(d)} onFocus={onFocus} onSelect={setSelectedNodeId} />
      ))}
    </>
  );
}

export function AnswerOrbit({ report }: { report: ScanReport }) {
  const palette = useScenePalette();
  const setSelectedNodeId = useAiseoStore((s) => s.setSelectedNodeId);
  const selectedNodeId = useAiseoStore((s) => s.selectedNodeId);
  const engineFilter = useAiseoStore((s) => s.engineFilter);
  const tourStep = useAiseoStore((s) => s.orbitTourStep);

  const model = useMemo(() => buildOrbitModel(report), [report]);
  const steps = useMemo(() => buildTourSteps(model), [model]);
  const [hover, setHover] = useState<Focus>(null);
  const labelRefs = useLabelRefs();

  // What's emphasised: hover first, then the tour step's subject, then the side-panel selection.
  const active: Focus = useMemo(() => {
    if (hover) return hover;
    const highlight = tourStep !== null ? steps[tourStep]?.highlight : undefined;
    if (highlight) return highlight.kind === "answer" ? { kind: "answer", probeIndex: highlight.probeIndex } : highlight;
    if (selectedNodeId?.startsWith("prompt:")) return { kind: "answer", probeIndex: Number(selectedNodeId.split(":").pop()) };
    if (selectedNodeId?.startsWith("domain:")) return { kind: "domain", domain: selectedNodeId.slice("domain:".length) };
    return null;
  }, [hover, tourStep, steps, selectedNodeId]);

  const labels = useMemo(
    () => toProjected(buildLabels(model, active, hover, engineFilter)),
    [model, active, hover, engineFilter],
  );

  return (
    <div className="relative h-full w-full">
      <SceneShell
        className="absolute inset-0"
        camera={{ position: [0, 40, 56], fov: 40, near: 0.5, far: 400 }}
        frameloop="demand"
        backgroundColor={palette.bg}
        onPointerMissed={() => setSelectedNodeId(null)}
        fallback={
          <div className="flex h-full items-center justify-center p-6 text-[13px] text-ink-2">
            3D isn&apos;t available in this browser. Switch to 2D to see every answer.
          </div>
        }
      >
        <OrbitScene
          model={model}
          steps={steps}
          active={active}
          engineFilter={engineFilter}
          labels={labels}
          labelRefs={labelRefs}
          onFocus={setHover}
        />
      </SceneShell>
      <LabelLayer labels={labels} refs={labelRefs} />
      <OrbitGuide model={model} steps={steps} />
    </div>
  );
}
