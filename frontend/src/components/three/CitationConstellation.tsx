"use client";

import { Html, OrbitControls } from "@react-three/drei";
import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { SceneShell } from "@/components/three/SceneShell";
import { computeForceLayout3D, type PositionedGraph, type PositionedNode } from "@/lib/graphLayout";
import { useAiseoStore, type ThemeMode } from "@/store/useAiseoStore";
import type { GraphPayload } from "@/types/aiseo";

const THEME_PALETTES: Record<
  ThemeMode,
  {
    bg: string;
    ringFloor: string;
    accent: string;
    accentRing: string;
    competitor: string;
    domain: string;
    domainActive: string;
    promptWon: string;
    promptMissed: string;
    arcRecommendWin: string;
    arcRecommendOther: string;
    arcCite: string;
    arcSupport: string;
  }
> = {
  light: {
    bg: "#F7F7F4",
    ringFloor: "#E0E2DB",
    accent: "#687B69",
    accentRing: "#536653",
    competitor: "#686D68",
    domain: "#929790",
    domainActive: "#B77A32",
    promptWon: "#28845A",
    promptMissed: "#C34D4D",
    arcRecommendWin: "#28845A",
    arcRecommendOther: "#B8BCB4",
    arcCite: "#B77A32",
    arcSupport: "#D6D8D0",
  },
  dark: {
    bg: "#111310",
    ringFloor: "#272C25",
    accent: "#91A68D",
    accentRing: "#A4B8A0",
    competitor: "#6B7268",
    domain: "#959B92",
    domainActive: "#D19146",
    promptWon: "#3FA073",
    promptMissed: "#D96565",
    arcRecommendWin: "#3FA073",
    arcRecommendOther: "#3D433B",
    arcCite: "#D19146",
    arcSupport: "#2B3029",
  },
};

function getNodeRadius(node: PositionedNode): number {
  if (node.kind === "brand") return 1.85;
  if (node.kind === "competitor") return 1.05 + Math.min(0.5, node.weight * 0.16);
  if (node.kind === "domain") return 0.95 + Math.min(0.7, node.weight * 0.18);
  return 0.95;
}

function PolarStage({ ringColor, accentColor }: { ringColor: string; accentColor: string }) {
  return (
    <group position={[0, -13, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      {[10, 20, 30].map((radius) => (
        <mesh key={radius}>
          <ringGeometry args={[radius - 0.04, radius, 96]} />
          <meshBasicMaterial color={ringColor} transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh>
        <ringGeometry args={[0.15, 0.25, 32]} />
        <meshBasicMaterial color={accentColor} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function BrandHeroNode({
  node,
  active,
  reducedMotion,
  accentColor,
  ringColor,
  onSelect,
  onHover,
}: {
  node: PositionedNode;
  active: boolean;
  reducedMotion: boolean;
  accentColor: string;
  ringColor: string;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (reducedMotion) return;
    if (ringRef.current) ringRef.current.rotation.z += delta * 0.3;
    if (coreRef.current) coreRef.current.rotation.y += delta * 0.2;
  });

  return (
    <group position={[node.x, node.y, node.z]}>
      <mesh
        ref={coreRef}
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
        <octahedronGeometry args={[active ? 2.1 : 1.8, 0]} />
        <meshStandardMaterial color={accentColor} roughness={0.32} metalness={0.45} />
      </mesh>
      <mesh ref={ringRef} rotation={[Math.PI / 2.6, 0.2, 0]}>
        <torusGeometry args={[2.65, 0.045, 12, 64]} />
        <meshStandardMaterial color={ringColor} roughness={0.38} metalness={0.55} />
      </mesh>
    </group>
  );
}

function ConstellationScene({ layout }: { layout: PositionedGraph }) {
  const theme = useAiseoStore((s) => s.theme);
  const palette = THEME_PALETTES[theme];

  const selectedNodeId = useAiseoStore((s) => s.selectedNodeId);
  const hoveredNodeId = useAiseoStore((s) => s.hoveredNodeId);
  const engineFilter = useAiseoStore((s) => s.engineFilter);
  const cameraPreset = useAiseoStore((s) => s.cameraPreset);
  const cameraPresetTick = useAiseoStore((s) => s.cameraPresetTick);
  const reducedMotion = useAiseoStore((s) => s.reducedMotion);
  const setSelectedNodeId = useAiseoStore((s) => s.setSelectedNodeId);
  const setHoveredNodeId = useAiseoStore((s) => s.setHoveredNodeId);

  const { camera } = useThree();
  const controlsRef = useRef<{ target: THREE.Vector3; update: () => void } | null>(null);
  const isUserOrbiting = useRef(false);
  const focusTarget = useRef(new THREE.Vector3(0, 0, 0));
  const cameraGoal = useRef<THREE.Vector3 | null>(null);

  const compMeshRef = useRef<THREE.InstancedMesh>(null);
  const domainMeshRef = useRef<THREE.InstancedMesh>(null);
  const promptMeshRef = useRef<THREE.InstancedMesh>(null);

  const brandNode = useMemo(() => layout.nodes.find((n) => n.kind === "brand") ?? null, [layout.nodes]);
  const competitorNodes = useMemo(
    () => layout.nodes.filter((n) => n.kind === "competitor"),
    [layout.nodes],
  );
  const domainNodes = useMemo(() => layout.nodes.filter((n) => n.kind === "domain"), [layout.nodes]);
  const promptNodes = useMemo(() => {
    const all = layout.nodes.filter((n) => n.kind === "prompt");
    if (engineFilter === "all") return all;
    return all.filter((n) => String(n.metadata.engine ?? "gemini") === engineFilter);
  }, [layout.nodes, engineFilter]);

  const visiblePromptIds = useMemo(() => new Set(promptNodes.map((p) => p.id)), [promptNodes]);
  const visibleLinks = useMemo(() => {
    if (engineFilter === "all") return layout.links;
    return layout.links.filter(
      (l) =>
        (l.source.kind !== "prompt" || visiblePromptIds.has(l.source.id)) &&
        (l.target.kind !== "prompt" || visiblePromptIds.has(l.target.id)),
    );
  }, [layout.links, engineFilter, visiblePromptIds]);

  const activeId = hoveredNodeId ?? selectedNodeId;

  const connectedIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeId) return set;
    set.add(activeId);
    for (const link of visibleLinks) {
      if (link.source.id === activeId) set.add(link.target.id);
      if (link.target.id === activeId) set.add(link.source.id);
    }
    return set;
  }, [activeId, visibleLinks]);

  useEffect(() => {
    if (!selectedNodeId) return;
    const node = layout.nodeMap.get(selectedNodeId);
    if (node) {
      focusTarget.current.set(node.x, node.y, node.z);
      isUserOrbiting.current = false;
    }
  }, [selectedNodeId, layout.nodeMap]);

  useEffect(() => {
    if (cameraPresetTick === 0) return;
    isUserOrbiting.current = false;
    focusTarget.current.set(0, 0, 0);
    if (cameraPreset === "top") {
      cameraGoal.current = new THREE.Vector3(0, 48, 0.5);
    } else {
      cameraGoal.current = new THREE.Vector3(0, 14, 42);
    }
  }, [cameraPreset, cameraPresetTick]);

  useEffect(() => {
    const populate = (
      mesh: THREE.InstancedMesh | null,
      nodes: PositionedNode[],
      colorFn: (n: PositionedNode, highlighted: boolean) => string,
      scaleVecFn?: (r: number) => [number, number, number],
    ) => {
      if (!mesh) return;
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();
      const bgColor = new THREE.Color(palette.bg);
      nodes.forEach((node, idx) => {
        const r = getNodeRadius(node);
        const highlighted = !activeId || connectedIds.has(node.id);
        const factor = node.id === activeId ? 1.24 : highlighted ? 1.0 : 0.85;
        dummy.position.set(node.x, node.y, node.z);
        if (scaleVecFn) {
          const [sx, sy, sz] = scaleVecFn(r * factor);
          dummy.scale.set(sx, sy, sz);
        } else {
          dummy.scale.setScalar(r * factor);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);

        color.set(colorFn(node, highlighted));
        if (!highlighted) color.lerp(bgColor, 0.65);
        mesh.setColorAt(idx, color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    populate(compMeshRef.current, competitorNodes, () => palette.competitor);
    populate(
      domainMeshRef.current,
      domainNodes,
      (_, highlighted) => (highlighted && activeId ? palette.domainActive : palette.domain),
      (r) => [r * 1.15, 0.34, r * 1.15],
    );
    populate(
      promptMeshRef.current,
      promptNodes,
      (n) => (n.status === "mentioned" ? palette.promptWon : palette.promptMissed),
      (r) => [r * 1.1, r * 0.72, r * 1.1],
    );
  }, [competitorNodes, domainNodes, promptNodes, activeId, connectedIds, palette]);

  const arcGeometry = useMemo(() => {
    const segmentsPerArc = 16;
    const positions = new Float32Array(visibleLinks.length * segmentsPerArc * 6);
    const colors = new Float32Array(visibleLinks.length * segmentsPerArc * 6);
    const c = new THREE.Color();
    const bgColor = new THREE.Color(palette.bg);
    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();

    visibleLinks.forEach((link, linkIdx) => {
      p0.set(link.source.x, link.source.y, link.source.z);
      p2.set(link.target.x, link.target.y, link.target.z);
      const dist = p0.distanceTo(p2);
      p1.copy(p0).add(p2).multiplyScalar(0.5);
      p1.y += Math.min(6.5, dist * 0.18);

      const touchesActive =
        activeId && (link.source.id === activeId || link.target.id === activeId);

      if (link.kind === "recommends") {
        c.set(link.target.kind === "brand" ? palette.arcRecommendWin : palette.arcRecommendOther);
      } else if (link.kind === "cites") {
        c.set(palette.arcCite);
      } else {
        c.set(palette.arcSupport);
      }

      if (activeId && !touchesActive) {
        c.lerp(bgColor, 0.78);
      }

      const curve = new THREE.QuadraticBezierCurve3(p0.clone(), p1.clone(), p2.clone());
      for (let s = 0; s < segmentsPerArc; s++) {
        curve.getPoint(s / segmentsPerArc, a);
        curve.getPoint((s + 1) / segmentsPerArc, b);
        const offset = (linkIdx * segmentsPerArc + s) * 6;
        positions[offset] = a.x;
        positions[offset + 1] = a.y;
        positions[offset + 2] = a.z;
        positions[offset + 3] = b.x;
        positions[offset + 4] = b.y;
        positions[offset + 5] = b.z;

        colors[offset] = c.r;
        colors[offset + 1] = c.g;
        colors[offset + 2] = c.b;
        colors[offset + 3] = c.r;
        colors[offset + 4] = c.g;
        colors[offset + 5] = c.b;
      }
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return geo;
  }, [visibleLinks, activeId, palette]);

  useEffect(() => () => arcGeometry.dispose(), [arcGeometry]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || isUserOrbiting.current) return;

    if (reducedMotion) {
      controls.target.copy(focusTarget.current);
      if (cameraGoal.current) {
        camera.position.copy(cameraGoal.current);
        cameraGoal.current = null;
      }
      controls.update();
      return;
    }

    if (cameraGoal.current) {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraGoal.current.x, 5, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraGoal.current.y, 5, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraGoal.current.z, 5, delta);
      if (camera.position.distanceTo(cameraGoal.current) < 0.15) {
        cameraGoal.current = null;
      }
    }

    if (controls.target.distanceTo(focusTarget.current) > 0.02) {
      controls.target.x = THREE.MathUtils.damp(controls.target.x, focusTarget.current.x, 5, delta);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, focusTarget.current.y, 5, delta);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, focusTarget.current.z, 5, delta);
      controls.update();
    }
  });

  const labeledNodes = useMemo(() => {
    return layout.nodes.filter((n) => {
      if (n.kind === "prompt" && engineFilter !== "all" && !visiblePromptIds.has(n.id)) return false;
      return (
        n.kind === "brand" ||
        n.kind === "competitor" ||
        n.id === activeId ||
        (n.kind === "domain" && connectedIds.has(n.id))
      );
    });
  }, [layout.nodes, activeId, connectedIds, engineFilter, visiblePromptIds]);

  const selectedNode = selectedNodeId ? layout.nodeMap.get(selectedNodeId) : null;

  const makeHandlers = (list: PositionedNode[]) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (typeof e.instanceId === "number" && list[e.instanceId]) {
        setSelectedNodeId(list[e.instanceId].id);
      }
    },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (typeof e.instanceId === "number" && list[e.instanceId]) {
        document.body.style.cursor = "pointer";
        setHoveredNodeId(list[e.instanceId].id);
      }
    },
    onPointerOut: () => {
      document.body.style.cursor = "auto";
      setHoveredNodeId(null);
    },
  });

  return (
    <>
      <color attach="background" args={[palette.bg]} />
      <fog attach="fog" args={[palette.bg, 56, 130]} />

      <ambientLight intensity={theme === "light" ? 0.95 : 0.6} />
      <directionalLight position={[20, 32, 22]} intensity={1.25} color="#FFFFFF" />
      <directionalLight position={[-18, -10, -16]} intensity={0.45} color={palette.accent} />

      <PolarStage ringColor={palette.ringFloor} accentColor={palette.accent} />

      <lineSegments geometry={arcGeometry}>
        <lineBasicMaterial vertexColors transparent opacity={0.9} />
      </lineSegments>

      {brandNode && (
        <BrandHeroNode
          node={brandNode}
          active={activeId === brandNode.id}
          reducedMotion={reducedMotion}
          accentColor={palette.accent}
          ringColor={palette.accentRing}
          onSelect={() => setSelectedNodeId(brandNode.id)}
          onHover={(h) => setHoveredNodeId(h ? brandNode.id : null)}
        />
      )}

      {competitorNodes.length > 0 && (
        <instancedMesh
          ref={compMeshRef}
          args={[undefined, undefined, competitorNodes.length]}
          {...makeHandlers(competitorNodes)}
        >
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial roughness={0.42} metalness={0.3} />
        </instancedMesh>
      )}

      {domainNodes.length > 0 && (
        <instancedMesh
          ref={domainMeshRef}
          args={[undefined, undefined, domainNodes.length]}
          {...makeHandlers(domainNodes)}
        >
          <cylinderGeometry args={[1, 1, 1, 6]} />
          <meshStandardMaterial roughness={0.35} metalness={0.35} />
        </instancedMesh>
      )}

      {promptNodes.length > 0 && (
        <instancedMesh
          ref={promptMeshRef}
          args={[undefined, undefined, promptNodes.length]}
          {...makeHandlers(promptNodes)}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial roughness={0.35} metalness={0.25} />
        </instancedMesh>
      )}

      {selectedNode && selectedNode.kind !== "brand" && (
        <mesh position={[selectedNode.x, selectedNode.y, selectedNode.z]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[getNodeRadius(selectedNode) * 1.4, getNodeRadius(selectedNode) * 1.56, 40]} />
          <meshBasicMaterial color={palette.accent} side={THREE.DoubleSide} transparent opacity={0.9} />
        </mesh>
      )}

      {labeledNodes.map((node) => {
        const isPrimary = node.kind === "brand" || node.id === activeId;
        return (
          <Html
            key={node.id}
            position={[node.x, node.y + getNodeRadius(node) + 0.95, node.z]}
            center
            distanceFactor={36}
            style={{ pointerEvents: "none" }}
          >
            <div
              className={`whitespace-nowrap rounded-[6px] border px-2 py-0.5 font-sans text-[11px] font-medium tracking-tight shadow-quiet ${
                isPrimary
                  ? "border-accent bg-surface text-ink"
                  : "border-line bg-surface/90 text-ink-2"
              }`}
            >
              {node.label.length > 36 ? `${node.label.slice(0, 34)}…` : node.label}
            </div>
          </Html>
        );
      })}

      <OrbitControls
        ref={(ctrl) => {
          controlsRef.current = ctrl as unknown as { target: THREE.Vector3; update: () => void } | null;
        }}
        enableDamping
        dampingFactor={0.06}
        minDistance={12}
        maxDistance={75}
        onStart={() => {
          isUserOrbiting.current = true;
          cameraGoal.current = null;
        }}
      />
    </>
  );
}

export function CitationConstellation({ graph }: { graph: GraphPayload }) {
  const layout = useMemo(() => computeForceLayout3D(graph), [graph]);

  return (
    <SceneShell
      camera={{ position: [0, 11, 31], fov: 46 }}
      frameloop="always"
      enablePostprocessing
      onPointerMissed={() => useAiseoStore.getState().setSelectedNodeId(null)}
      fallback={
        <div className="flex h-full w-full items-center justify-center font-mono text-xs text-muted">
          3D Constellation unavailable on this device.
        </div>
      }
    >
      <ConstellationScene layout={layout} />
    </SceneShell>
  );
}
