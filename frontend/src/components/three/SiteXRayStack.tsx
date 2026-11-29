"use client";

import { Html, OrbitControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { SceneShell } from "@/components/three/SceneShell";
import { useAiseoStore, type ThemeMode } from "@/store/useAiseoStore";
import type { Severity, TechnicalAuditResult } from "@/types/aiseo";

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

const SEVERITY_COLORS: Record<ThemeMode, Record<Severity, string>> = {
  light: {
    pass: "#28845A",
    warning: "#B77A32",
    critical: "#C34D4D",
  },
  dark: {
    pass: "#3FA073",
    warning: "#D19146",
    critical: "#D96565",
  },
};

function LayerSlab({
  layer,
  selected,
  hovered,
  reducedMotion,
  theme,
  onSelect,
  onHover,
}: {
  layer: XRayLayerInfo;
  selected: boolean;
  hovered: boolean;
  reducedMotion: boolean;
  theme: ThemeMode;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const scanBeamRef = useRef<THREE.Mesh>(null);
  const baseY = (2 - layer.index) * 1.95;
  const accent = SEVERITY_COLORS[theme][layer.severity];

  const slabColor =
    theme === "light"
      ? selected
        ? "#E6E8E1"
        : "#FFFFFF"
      : selected
        ? "#242923"
        : "#191C18";
  const inlayColor =
    theme === "light"
      ? selected
        ? "#DCE0D6"
        : "#F0F0EC"
      : selected
        ? "#2C322B"
        : "#20241F";
  const beamColor = theme === "light" ? "#687B69" : "#91A68D";

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const targetZ = selected ? 1.9 : hovered ? 0.75 : 0;
    const targetY = selected ? baseY + 0.16 : baseY;

    if (reducedMotion) {
      group.position.set(0, targetY, targetZ);
    } else {
      group.position.y = THREE.MathUtils.damp(group.position.y, targetY, 8, delta);
      group.position.z = THREE.MathUtils.damp(group.position.z, targetZ, 8, delta);
    }

    if (scanBeamRef.current && selected && !reducedMotion) {
      scanBeamRef.current.position.z = Math.sin(state.clock.elapsedTime * 1.6) * 1.95;
    }
  });

  return (
    <group ref={groupRef} position={[0, baseY, 0]}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
          onHover(true);
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
          onHover(false);
        }}
      >
        <boxGeometry args={[7.4, 0.32, 4.4]} />
        <meshStandardMaterial color={slabColor} roughness={0.4} metalness={0.18} />
      </mesh>

      <mesh position={[0, 0.17, 0]}>
        <boxGeometry args={[6.9, 0.03, 3.9]} />
        <meshStandardMaterial color={inlayColor} roughness={0.5} metalness={0.12} />
      </mesh>

      <mesh position={[0, 0, 2.22]}>
        <boxGeometry args={[7.4, 0.08, 0.04]} />
        <meshBasicMaterial color={accent} />
      </mesh>

      {selected && (
        <mesh ref={scanBeamRef} position={[0, 0.2, 0]}>
          <boxGeometry args={[7.0, 0.025, 0.04]} />
          <meshBasicMaterial color={beamColor} transparent opacity={0.85} />
        </mesh>
      )}

      <Html position={[3.95, 0, 0]} center={false} style={{ pointerEvents: "none" }}>
        <div
          className={`w-44 rounded-[8px] border px-2.5 py-1.5 shadow-quiet backdrop-blur-md transition-colors ${
            selected ? "border-accent bg-surface text-ink" : "border-line bg-surface/90 text-ink-2"
          }`}
        >
          <div className="flex items-center justify-between gap-2 font-mono text-[9px] tracking-wider text-muted">
            <span className="truncate">{layer.code}</span>
            <span className="shrink-0" style={{ color: accent }}>
              {layer.severity.toUpperCase()}
            </span>
          </div>
          <div className="truncate text-[11px] font-semibold text-ink">{layer.title}</div>
        </div>
      </Html>
    </group>
  );
}

export function SiteXRayStack({ audit }: { audit: TechnicalAuditResult }) {
  const [hoveredLayer, setHoveredLayer] = useState<number | null>(null);
  const theme = useAiseoStore((s) => s.theme);
  const selectedXRayLayer = useAiseoStore((s) => s.selectedXRayLayer);
  const setSelectedXRayLayer = useAiseoStore((s) => s.setSelectedXRayLayer);
  const reducedMotion = useAiseoStore((s) => s.reducedMotion);

  const layers = useMemo(() => buildXRayLayers(audit), [audit]);
  const bgColor = theme === "light" ? "#F7F7F4" : "#111310";

  return (
    <SceneShell
      camera={{ position: [7.6, 3.4, 15.2], fov: 38 }}
      frameloop="always"
      backgroundColor={bgColor}
      fallback={
        <div className="flex h-full w-full items-center justify-center font-mono text-xs text-muted">
          3D Site X-Ray unavailable on this device.
        </div>
      }
    >
      <ambientLight intensity={theme === "light" ? 0.95 : 0.65} />
      <directionalLight position={[10, 14, 12]} intensity={1.15} color="#FFFFFF" />
      <directionalLight
        position={[-10, -6, -8]}
        intensity={0.4}
        color={theme === "light" ? "#687B69" : "#91A68D"}
      />

      <group position={[-1.9, -0.1, 0]}>
        {layers.map((layer) => (
          <LayerSlab
            key={layer.index}
            layer={layer}
            selected={selectedXRayLayer === layer.index}
            hovered={hoveredLayer === layer.index}
            reducedMotion={reducedMotion}
            theme={theme}
            onSelect={() => setSelectedXRayLayer(layer.index)}
            onHover={(isHover) => setHoveredLayer(isHover ? layer.index : null)}
          />
        ))}
      </group>

      <OrbitControls enableDamping dampingFactor={0.07} minDistance={7} maxDistance={22} />
    </SceneShell>
  );
}
