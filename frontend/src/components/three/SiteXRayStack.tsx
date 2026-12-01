"use client";

import { Line, OrbitControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import gsap from "gsap";
import { ChevronDown, RotateCcw } from "lucide-react";
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { LabelLayer, LabelProjector, type ProjectedLabel, useLabelRefs } from "@/components/three/SceneLabels";
import { SceneShell } from "@/components/three/SceneShell";
import { usePrefersReducedMotion, useScenePalette, type ScenePalette } from "@/components/three/useScenePalette";
import { fetchActionPlan } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { ScanReport, ScoreComponent, Severity, TechnicalAuditResult } from "@/types/aiseo";

export interface XRayLayerInfo {
  index: number;
  category: TechnicalAuditResult["findings"][number]["category"];
  code: string;
  title: string;
  subtitle: string;
  severity: Severity;
}

export function buildXRayLayers(audit: TechnicalAuditResult): XRayLayerInfo[] {
  const findSeverity = (cat: XRayLayerInfo["category"]): Severity => {
    const matches = audit.findings.filter((f) => f.category === cat);
    if (matches.some((m) => m.severity === "critical")) return "critical";
    if (matches.some((m) => m.severity === "warning")) return "warning";
    return "pass";
  };

  const blockedCount = audit.crawler_statuses.filter((c) => c.status === "blocked").length;

  return [
    {
      index: 0,
      category: "crawlers",
      code: "01 // GATEKEEPER",
      title: "robots.txt AI Policies",
      subtitle: blockedCount ? `${blockedCount} AI bot(s) blocked` : "All AI search bots permitted",
      severity: findSeverity("crawlers"),
    },
    {
      index: 1,
      category: "rendering",
      code: "02 // RENDERING",
      title: "Raw SSR HTML vs JS Shell",
      subtitle: audit.render_check.js_diff?.checked
        ? `${audit.render_check.js_diff.hidden_pct}% hidden in JS`
        : audit.render_check.ssr_extractable
          ? `${audit.answer_first.word_count} SSR words extractable`
          : "Low raw HTML / JS shell trap",
      severity: findSeverity("rendering"),
    },
    {
      index: 2,
      category: "schema",
      code: "03 // ENTITIES",
      title: "JSON-LD Knowledge Graph",
      subtitle: audit.schema_check.found_types.length
        ? audit.schema_check.found_types.join(", ")
        : "No structured schemas detected",
      severity: findSeverity("schema"),
    },
    {
      index: 3,
      category: "llms_txt",
      code: "04 // MANIFEST",
      title: "/llms.txt Index",
      subtitle: audit.llms_txt.exists ? `${audit.llms_txt.line_count} lines live` : "Missing /llms.txt",
      severity: findSeverity("llms_txt"),
    },
    {
      index: 4,
      category: "content",
      code: "05 // RAG BLOCKS",
      title: "Answer-First Copy & Tables",
      subtitle: `${Math.round(audit.answer_first.question_heading_ratio * 100)}% Q-headings · ${audit.answer_first.table_count} table(s)`,
      severity: findSeverity("content"),
    },
  ];
}


// ---------------------------------------------------------------------------------------
// 3D Site Audit: a stack of meters a crawler reads from the top layer down
// ---------------------------------------------------------------------------------------

const LAYER_GAP = 1.9;
const SLAB = { w: 7.4, h: 0.3, d: 4.4 };
const FILL = { w: 6.9, d: 3.9 };
const SELECT_Z = 1.5;
const STACK_X = -1.6; // shift left so the labels on the right fit

type Level = "full" | "partial" | "low";

interface StackLayer {
  index: number;
  code: string;
  category: XRayLayerInfo["category"];
  label: string;
  summary: string;
  earned: number;
  /** Points from the latest live Verify, if there is one. */
  live: number | null;
  max: number;
  y: number;
}

const levelOf = (earned: number, max: number): Level =>
  earned >= max ? "full" : earned / max >= 0.5 ? "partial" : "low";
const levelColor = (palette: ScenePalette, level: Level) =>
  level === "full" ? palette.success : level === "partial" ? palette.warning : palette.error;
const shownPoints = (l: StackLayer) => l.live ?? l.earned;
const fraction = (points: number, max: number) => Math.max(0.0001, Math.min(1, points / max));

function buildStack(audit: TechnicalAuditResult, verified: Partial<Record<string, ScoreComponent>>): StackLayer[] {
  const byCategory = new Map((audit.score_breakdown ?? []).map((c) => [c.category, c]));
  return buildXRayLayers(audit).map((layer) => {
    const comp = byCategory.get(layer.category);
    const live = verified[layer.category];
    return {
      index: layer.index,
      code: String(layer.index + 1).padStart(2, "0"),
      category: layer.category,
      label: comp?.label ?? layer.title,
      summary: live?.summary ?? comp?.summary ?? layer.subtitle,
      earned: comp?.earned ?? 0,
      live: live ? live.earned : null,
      max: comp?.max_points ?? 1,
      y: (2 - layer.index) * LAYER_GAP,
    };
  });
}

function rectangle(w: number, d: number, y: number): [number, number, number][] {
  return [
    [-w / 2, y, -d / 2],
    [w / 2, y, -d / 2],
    [w / 2, y, d / 2],
    [-w / 2, y, d / 2],
    [-w / 2, y, -d / 2],
  ];
}

interface SceneRefs {
  groups: MutableRefObject<(THREE.Group | null)[]>;
  fills: MutableRefObject<(THREE.Group | null)[]>;
  beam: MutableRefObject<THREE.Group | null>;
  beamMaterial: MutableRefObject<THREE.MeshBasicMaterial | null>;
}

function Slab({
  layer,
  palette,
  refs,
  onSelect,
}: {
  layer: StackLayer;
  palette: ScenePalette;
  refs: SceneRefs;
  onSelect: () => void;
}) {
  const color = levelColor(palette, levelOf(shownPoints(layer), layer.max));
  // Large areas read calmer slightly desaturated toward the surface; the hue stays the level's.
  const fillColor = useMemo(
    () => `#${new THREE.Color(color).lerp(new THREE.Color(palette.surface), 0.25).getHexString()}`,
    [color, palette.surface],
  );
  const top = SLAB.h / 2;
  const outline = useMemo(() => rectangle(SLAB.w, SLAB.d, top + 0.002), [top]);
  const showScanMarker = layer.live !== null && layer.live !== layer.earned;

  return (
    <group ref={(g) => void (refs.groups.current[layer.index] = g)} position={[0, layer.y, 0]}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
        }}
      >
        <boxGeometry args={[SLAB.w, SLAB.h, SLAB.d]} />
        <meshStandardMaterial color={palette.surface} roughness={0.55} metalness={0.05} />
      </mesh>
      <Line points={outline} color={palette.border} lineWidth={1} />

      {/* Track: the points available, in a light step of the level colour */}
      <mesh position={[0, top + 0.012, 0]}>
        <boxGeometry args={[FILL.w, 0.02, FILL.d]} />
        <meshBasicMaterial color={color} transparent opacity={0.16} />
      </mesh>

      {/* Fill: the points earned. Anchored at the left edge and scaled along x by GSAP. */}
      <group
        ref={(g) => void (refs.fills.current[layer.index] = g)}
        position={[-FILL.w / 2, top + 0.03, 0]}
        scale={[0.0001, 1, 1]}
      >
        <mesh position={[FILL.w / 2, 0, 0]}>
          <boxGeometry args={[FILL.w, 0.035, FILL.d]} />
          <meshStandardMaterial color={fillColor} roughness={0.6} />
        </mesh>
      </group>

      {/* Where the scan left it, when a live re-check has since changed the score */}
      {showScanMarker && (
        <mesh position={[-FILL.w / 2 + FILL.w * (layer.earned / layer.max), top + 0.06, 0]}>
          <boxGeometry args={[0.07, 0.07, FILL.d + 0.2]} />
          <meshBasicMaterial color={palette.ink} transparent opacity={0.55} />
        </mesh>
      )}
    </group>
  );
}

function Beam({ palette, refs }: { palette: ScenePalette; refs: SceneRefs }) {
  const outline = useMemo(() => rectangle(SLAB.w + 0.8, SLAB.d + 0.6, 0), []);
  return (
    <group ref={refs.beam} visible={false}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[SLAB.w + 0.8, SLAB.d + 0.6]} />
        <meshBasicMaterial
          ref={refs.beamMaterial}
          color={palette.accent}
          transparent
          opacity={0.14}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <Line points={outline} color={palette.accent} lineWidth={1.5} />
    </group>
  );
}

/** Camera framing, the scan-beam timeline, and selected-layer motion. */
function Director({
  layers,
  refs,
  ready,
  replayTick,
  selectedIndex,
  onReveal,
}: {
  layers: StackLayer[];
  refs: SceneRefs;
  ready: boolean;
  replayTick: number;
  selectedIndex: number;
  onReveal: (count: number) => void;
}) {
  const { camera, controls, size, invalidate } = useThree();
  const reducedMotion = usePrefersReducedMotion();
  const timeline = useRef<gsap.core.Timeline | null>(null);

  // Fit the whole stack plus its labels in view.
  useEffect(() => {
    const ctrl = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (!ctrl || size.width === 0) return;
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 38;
    const aspect = size.width / Math.max(size.height, 1);
    const distance = 8.2 / Math.tan(THREE.MathUtils.degToRad(fov / 2)) / Math.min(1, aspect);
    // On tall, narrow canvases (phones) shift the stack left so its labels fit.
    const target = new THREE.Vector3(aspect < 0.8 ? 1.6 : -0.2, -0.2, 0);
    camera.position.copy(target.clone().add(new THREE.Vector3(0.55, 0.42, 1).normalize().multiplyScalar(distance)));
    ctrl.target.copy(target);
    ctrl.update();
    invalidate();
  }, [camera, controls, size.width, size.height, invalidate]);

  // The beam reads each layer top to bottom; each fills as the beam passes.
  useEffect(() => {
    if (!ready) return;
    const fills = refs.fills.current;
    const beam = refs.beam.current;
    const beamMaterial = refs.beamMaterial.current;
    timeline.current?.kill();

    if (reducedMotion || !beam || !beamMaterial) {
      layers.forEach((l) => fills[l.index]?.scale.set(fraction(shownPoints(l), l.max), 1, 1));
      if (beam) beam.visible = false;
      onReveal(layers.length);
      invalidate();
      return;
    }

    layers.forEach((l) => fills[l.index]?.scale.set(0.0001, 1, 1));
    onReveal(0);
    beam.visible = true;
    beam.position.y = layers[0].y + 1.6;
    beamMaterial.opacity = 0.14;

    // Explicit start times: the beam moves continuously, and each layer starts filling
    // the moment the beam reaches it (rather than the beam waiting for each fill).
    const tl = gsap.timeline({ onUpdate: invalidate });
    let t = 0;
    layers.forEach((l, i) => {
      const fill = fills[l.index];
      const move = i === 0 ? 0.45 : 0.35;
      tl.to(beam.position, { y: l.y + 0.3, duration: move, ease: "power1.inOut" }, t);
      t += move;
      tl.call(() => onReveal(i + 1), [], t);
      if (fill) tl.to(fill.scale, { x: fraction(l.earned, l.max), duration: 0.5, ease: "power2.out" }, t);
    });
    tl.to(beam.position, { y: layers[layers.length - 1].y - 1.4, duration: 0.4, ease: "power1.in" }, t);
    tl.to(beamMaterial, { opacity: 0, duration: 0.3 }, t);
    tl.call(
      () => {
        beam.visible = false;
        invalidate(); // demand rendering: draw one more frame so the beam actually disappears
      },
      [],
      t + 0.4,
    );
    // Live re-checks that changed a score rise (or drop) to their new level afterwards.
    const changed = layers.filter((l) => l.live !== null && l.live !== l.earned);
    if (changed.length) {
      tl.addLabel("live", "+=0.25");
      changed.forEach((l) => {
        const fill = fills[l.index];
        if (fill) tl.to(fill.scale, { x: fraction(l.live!, l.max), duration: 0.9, ease: "power2.inOut" }, "live");
      });
    }
    timeline.current = tl;
    return () => {
      tl.kill();
    };
  }, [ready, replayTick, layers, reducedMotion]);

  // Selected layer slides forward so it reads as "pulled out".
  useEffect(() => {
    layers.forEach((l) => {
      const group = refs.groups.current[l.index];
      if (!group) return;
      const z = l.index === selectedIndex ? SELECT_Z : 0;
      if (reducedMotion) {
        group.position.z = z;
        invalidate();
      } else {
        gsap.to(group.position, { z, duration: 0.45, ease: "power2.out", onUpdate: invalidate });
      }
    });
  }, [selectedIndex, layers, reducedMotion, invalidate]);

  return null;
}

function XRayGuide({ hasLive, onReplay }: { hasLive: boolean; onReplay: () => void }) {
  const [open, setOpen] = useState(true);
  useEffect(() => setOpen(window.innerWidth >= 768), []);
  return (
    <section
      className="pointer-events-auto absolute left-3 top-3 z-20 w-[min(300px,calc(100%-24px))] rounded-[12px] border border-line bg-surface/95 shadow-quiet backdrop-blur-md"
      aria-labelledby="xray-guide-heading"
    >
      <div className="flex items-center justify-between gap-2 px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex flex-1 items-center gap-1.5 text-left"
        >
          <span id="xray-guide-heading" className="text-[13px] font-semibold text-ink">
            How to read this
          </span>
          <ChevronDown className={`h-4 w-4 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <button
          type="button"
          onClick={onReplay}
          className="inline-flex items-center gap-1 rounded-[6px] border border-line bg-canvas px-2 py-1 text-[12px] font-medium text-ink-2 hover:bg-subtle hover:text-ink"
        >
          <RotateCcw className="h-3 w-3" aria-hidden />
          Replay scan
        </button>
      </div>
      {open && (
        <div className="space-y-1.5 border-t border-line px-4 pb-3 pt-2.5 text-[12px] leading-snug text-ink-2">
          <p>
            <strong className="text-ink">A crawler reads your site from the top layer down.</strong> Each layer is
            one check.
          </p>
          <p>
            <strong className="text-ink">Each layer fills with the points it earned:</strong>{" "}
            <span className="font-medium text-success">green</span> = full marks,{" "}
            <span className="font-medium text-warning">amber</span> = partly met,{" "}
            <span className="font-medium text-error">red</span> = mostly missing.
          </p>
          {hasLive && (
            <p>
              <strong className="text-ink">Dark marker = score at scan time.</strong> The fill shows your latest
              Verify result.
            </p>
          )}
          <p>Select a layer to see what was found and how to fix it.</p>
        </div>
      )}
    </section>
  );
}

function buildLabels(
  layers: StackLayer[],
  palette: ScenePalette,
  revealed: number,
  selectedIndex: number,
  readiness: number,
): ProjectedLabel[] {
  const labels: ProjectedLabel[] = layers.map((l) => {
    const shown = shownPoints(l);
    const lost = l.max - shown;
    const score =
      l.live !== null && l.live !== l.earned
        ? `${l.earned} → ${l.live}/${l.max} verified`
        : shown >= l.max
          ? `${shown}/${l.max} · full marks`
          : `${shown}/${l.max} · −${lost} pts`;
    const selected = l.index === selectedIndex;
    return {
      id: `layer${l.index}`,
      at: [STACK_X + SLAB.w / 2 + 0.35, l.y, selected ? SELECT_Z : 0],
      anchor: "left",
      className: `w-[150px] rounded-[8px] border px-2 py-1 sm:w-[200px] sm:px-2.5 sm:py-1.5shadow-quiet backdrop-blur-sm transition-opacity duration-300 ${
        selected ? "border-accent bg-surface" : "border-line bg-surface/90"
      } ${l.index < revealed ? "opacity-100" : "opacity-0"}`,
      content: (
        <div className="flex items-start gap-2">
          <span
            className="mt-1 h-2 w-2 shrink-0 rounded-full"
            style={{ background: levelColor(palette, levelOf(shown, l.max)) }}
          />
          <div className="min-w-0">
            <div className="truncate text-[11px] font-semibold text-ink">
              <span className="font-mono font-normal text-muted">{l.code}</span> {l.label}
            </div>
            <div className="text-[11px] text-ink-2">{score}</div>
          </div>
        </div>
      ),
    };
  });

  const top = layers[0];
  const bottom = layers[layers.length - 1];
  if (top) {
    labels.push({
      id: "caption",
      at: [STACK_X + SLAB.w / 2 + 0.35, top.y + 1.05, 0],
      anchor: "left",
      className: "whitespace-nowrap font-mono text-[10px] text-muted",
      content: "How a crawler reads your site ↓",
    });
  }
  if (bottom) {
    const live = layers.reduce((s, l) => s + shownPoints(l), 0);
    labels.push({
      id: "total",
      at: [STACK_X, bottom.y - 1.15, 0],
      className: `whitespace-nowrap rounded-[6px] border border-line bg-surface/90 px-2 py-1 text-[12px] text-ink transition-opacity duration-300 ${
        revealed >= layers.length ? "opacity-100" : "opacity-0"
      }`,
      content:
        live !== readiness ? (
          <>
            Site readiness {readiness} → <strong className="text-success">{live}</strong> verified
          </>
        ) : (
          <>
            Site readiness <strong>{readiness}</strong>/100
          </>
        ),
    });
  }
  return labels;
}

function StackScene({
  layers,
  palette,
  refs,
  ready,
  replayTick,
  labels,
  labelRefs,
  onReveal,
}: {
  layers: StackLayer[];
  palette: ScenePalette;
  refs: SceneRefs;
  ready: boolean;
  replayTick: number;
  labels: ProjectedLabel[];
  labelRefs: ReturnType<typeof useLabelRefs>;
  onReveal: (count: number) => void;
}) {
  const selectedIndex = useAiseoStore((s) => s.selectedXRayLayer);
  const setSelected = useAiseoStore((s) => s.setSelectedXRayLayer);
  return (
    <>
      <ambientLight intensity={palette.theme === "light" ? 0.95 : 0.6} />
      <directionalLight position={[10, 14, 12]} intensity={1.1} />
      <directionalLight position={[-10, -6, -8]} intensity={0.35} color={palette.accent} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={8} maxDistance={48} />
      <Director
        layers={layers}
        refs={refs}
        ready={ready}
        replayTick={replayTick}
        selectedIndex={selectedIndex}
        onReveal={onReveal}
      />
      <LabelProjector labels={labels} refs={labelRefs} />
      <group position={[STACK_X, 0, 0]}>
        {layers.map((layer) => (
          <Slab key={layer.index} layer={layer} palette={palette} refs={refs} onSelect={() => setSelected(layer.index)} />
        ))}
        <Beam palette={palette} refs={refs} />
      </group>
    </>
  );
}

export function SiteXRayStack({ report }: { report: ScanReport }) {
  const palette = useScenePalette();
  const selectedIndex = useAiseoStore((s) => s.selectedXRayLayer);
  const [verified, setVerified] = useState<Partial<Record<string, ScoreComponent>>>({});
  const [ready, setReady] = useState(false);
  const [revealed, setRevealed] = useState(0);
  const [replayTick, setReplayTick] = useState(0);
  const labelRefs = useLabelRefs();
  const refs: SceneRefs = {
    groups: useRef<(THREE.Group | null)[]>([]),
    fills: useRef<(THREE.Group | null)[]>([]),
    beam: useRef<THREE.Group | null>(null),
    beamMaterial: useRef<THREE.MeshBasicMaterial | null>(null),
  };

  // Live Verify results from the action plan (none for the read-only demo report).
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setVerified({});
    fetchActionPlan(report.id)
      .then((plan) => {
        if (cancelled || !plan.can_verify) return;
        const live: Partial<Record<string, ScoreComponent>> = {};
        for (const item of plan.items) if (item.verified) live[item.category] = item.verified;
        setVerified(live);
      })
      .catch(() => {
        // No plan data: show scan-time scores only.
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [report.id]);

  const layers = useMemo(() => buildStack(report.technical_audit, verified), [report.technical_audit, verified]);
  const labels = useMemo(
    () => buildLabels(layers, palette, revealed, selectedIndex, report.technical_audit.readiness_score),
    [layers, palette, revealed, selectedIndex, report.technical_audit.readiness_score],
  );
  const hasLive = layers.some((l) => l.live !== null && l.live !== l.earned);

  return (
    <div className="relative h-full w-full">
      <SceneShell
        className="absolute inset-0"
        camera={{ position: [10, 8, 18], fov: 38 }}
        frameloop="demand"
        backgroundColor={palette.bg}
        fallback={
          <div className="flex h-full items-center justify-center p-6 text-[13px] text-ink-2">
            3D isn&apos;t available in this browser. Switch to 2D to see the checklist.
          </div>
        }
      >
        <StackScene
          layers={layers}
          palette={palette}
          refs={refs}
          ready={ready}
          replayTick={replayTick}
          labels={labels}
          labelRefs={labelRefs}
          onReveal={setRevealed}
        />
      </SceneShell>
      <LabelLayer labels={labels} refs={labelRefs} />
      <XRayGuide hasLive={hasLive} onReplay={() => setReplayTick((t) => t + 1)} />
    </div>
  );
}
