"use client";

import { OrbitControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";

import { AnswerSpoke, DomainNode, EngineLevel, describeFocus, type Focus } from "@/components/three/OrbitParts";
import { LabelLayer, LabelProjector, type ProjectedLabel, useLabelRefs } from "@/components/three/SceneLabels";
import { HeroOrbitFallback } from "@/components/three/HeroOrbitFallback";
import { SceneShell } from "@/components/three/SceneShell";
import { usePrefersReducedMotion, useScenePalette } from "@/components/three/useScenePalette";
import {
  buildOrbitModel,
  type OrbitAnswer,
  type OrbitDomain,
  type OrbitModel,
  type OrbitSource,
} from "@/lib/answerOrbit";

const noop = () => {};

function FitCamera({ model }: { model: OrbitModel }) {
  const { camera, controls, size, invalidate } = useThree();
  useEffect(() => {
    const ctrl = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (!ctrl || size.width === 0) return;
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 40;
    const aspect = size.width / Math.max(size.height, 1);
    const distance = ((model.radius - 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2)) / Math.min(1, aspect)) * 0.9;
    // Aim below the centre so the orbit sits above the caption bar at the bottom of the card.
    const target = new THREE.Vector3(0, -6.5, 0);
    camera.position.copy(target.clone().add(new THREE.Vector3(0, 0.78, 1).normalize().multiplyScalar(distance)));
    ctrl.target.copy(target);
    ctrl.update();
    invalidate();
  }, [camera, controls, size.width, size.height, model.radius, invalidate]);
  return null;
}

function HeroScene({
  model,
  hover,
  onHover,
  labels,
  labelRefs,
}: {
  model: OrbitModel;
  hover: Focus;
  onHover: (f: Focus) => void;
  labels: ProjectedLabel[];
  labelRefs: ReturnType<typeof useLabelRefs>;
}) {
  const palette = useScenePalette("light");
  const reducedMotion = usePrefersReducedMotion();

  const answerEmphasis = (a: OrbitAnswer) => {
    if (!hover) return "normal" as const;
    if (hover.kind === "answer") return hover.probeIndex === a.probeIndex ? ("focus" as const) : ("dim" as const);
    return model.domains.find((d) => d.domain === hover.domain)?.citedBy.includes(a.probeIndex)
      ? ("focus" as const)
      : ("dim" as const);
  };
  const domainEmphasis = (d: OrbitDomain) => {
    if (!hover) return "normal" as const;
    if (hover.kind === "domain") return hover.domain === d.domain ? ("focus" as const) : ("dim" as const);
    return d.citedBy.includes(hover.probeIndex) ? ("focus" as const) : ("dim" as const);
  };

  return (
    <>
      <ambientLight intensity={0.8} />
      <directionalLight position={[12, 24, 16]} intensity={1.05} />
      {/* No zoom or pan: the page must scroll normally over the hero. Rotation pauses on hover. */}
      <OrbitControls
        makeDefault
        enableZoom={false}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        autoRotate={!reducedMotion && !hover}
        autoRotateSpeed={0.55}
        minPolarAngle={0.35}
        maxPolarAngle={1.15}
      />
      <FitCamera model={model} />
      <LabelProjector labels={labels} refs={labelRefs} />
      {model.engines.map((e) => (
        <EngineLevel key={e.engine} model={model} y={e.y} dim={false} palette={palette} />
      ))}
      {model.answers.map((a) => (
        <AnswerSpoke key={a.probeIndex} answer={a} palette={palette} emphasis={answerEmphasis(a)} onFocus={onHover} onSelect={noop} />
      ))}
      {model.domains.map((d) => (
        <DomainNode key={d.domain} domain={d} model={model} palette={palette} emphasis={domainEmphasis(d)} onFocus={onHover} onSelect={noop} />
      ))}
    </>
  );
}

// Illustrative, brand-free data: the hero explains how results are shown, it doesn't
// present anyone's results. (Real results appear only in the workspace.)
const src = (domain: string) => ({ title: domain, url: "", domain });
const ILLUSTRATION: OrbitSource = {
  brand_name: "Your brand",
  visibility: {
    prompt_results: [
      { prompt: "Best tool for a small team?", engine: "gemini", mentioned_brands: ["Competitor A", "Competitor B", "Competitor C"], brand_mentioned: false, brand_rank: null, cited_sources: [src("Review site"), src("Forum thread")] },
      { prompt: "Best tool for a small team?", engine: "openai", mentioned_brands: ["Competitor A", "Your brand", "Competitor B"], brand_mentioned: true, brand_rank: 2, cited_sources: [src("Review site"), src("Comparison blog")] },
      { prompt: "Which option has transparent pricing?", engine: "gemini", mentioned_brands: ["Your brand", "Competitor A"], brand_mentioned: true, brand_rank: 1, cited_sources: [src("Your website")] },
      { prompt: "Which option has transparent pricing?", engine: "openai", mentioned_brands: ["Competitor B", "Competitor A"], brand_mentioned: false, brand_rank: null, cited_sources: [src("Forum thread")] },
      { prompt: "Your brand vs Competitor A?", engine: "gemini", mentioned_brands: ["Competitor A", "Your brand"], brand_mentioned: true, brand_rank: 2, cited_sources: [src("Comparison blog")] },
      { prompt: "Your brand vs Competitor A?", engine: "openai", mentioned_brands: ["Your brand", "Competitor A"], brand_mentioned: true, brand_rank: 1, cited_sources: [src("Your website"), src("Review site")] },
      { prompt: "Easiest setup for a remote team?", engine: "gemini", mentioned_brands: ["Competitor B", "Competitor C", "Competitor A"], brand_mentioned: false, brand_rank: null, cited_sources: [src("Forum thread"), src("Review site")] },
      { prompt: "Easiest setup for a remote team?", engine: "openai", mentioned_brands: ["Competitor C", "Your brand"], brand_mentioned: true, brand_rank: 2, cited_sources: [src("Comparison blog")] },
    ],
  },
};

/** Homepage hero: an illustration of the Answer Orbit, explaining how OpticGEO shows AI visibility. */
export function HeroOrbit() {
  const palette = useScenePalette("light");
  const reducedMotion = usePrefersReducedMotion();
  const [hover, setHover] = useState<Focus>(null);
  const labelRefs = useLabelRefs();
  const model = useMemo(() => buildOrbitModel(ILLUSTRATION), []);

  const labels = useMemo<ProjectedLabel[]>(() => {
    const tip = describeFocus(hover, model);
    return tip
      ? [
          {
            id: "tip",
            at: tip.at,
            content: tip.text.replace(" Click to read it.", "").replace(" Click for its links.", ""),
            className:
              "w-max max-w-[240px] rounded-[8px] border border-line bg-surface px-2.5 py-1.5 text-[12px] leading-snug text-ink shadow-quiet-lg",
          },
        ]
      : [];
  }, [hover, model]);

  return (
    <div className="relative h-[340px] w-full overflow-hidden rounded-[12px] border border-line bg-surface shadow-quiet">
      <SceneShell
        className="absolute inset-0"
        camera={{ position: [0, 40, 56], fov: 40, near: 0.5, far: 400 }}
        frameloop={reducedMotion ? "demand" : "always"}
        backgroundColor={palette.bg}
        fallback={<HeroOrbitFallback />}
        label="Illustration: AI answers to buyer questions arranged in rings. Brands closer to the centre were ranked higher; your brand is shown in green."
      >
        <HeroScene model={model} hover={hover} onHover={setHover} labels={labels} labelRefs={labelRefs} />
      </SceneShell>
      <LabelLayer labels={labels} refs={labelRefs} />

      <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 border-t border-line/70 bg-surface/90 px-4 py-2 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-3 text-[12px]">
          <span className="truncate text-ink">
            Every AI answer, mapped: <strong className="font-semibold">closer to the centre = ranked higher</strong>
          </span>
          <Link href="#top" className="inline-flex shrink-0 items-center gap-1 font-medium text-accent hover:underline">
            Try it <ArrowRight className="h-3 w-3" aria-hidden />
          </Link>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-ink-2">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-success" aria-hidden /> Your brand
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-muted" aria-hidden /> Competitors
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full border-2 border-error" aria-hidden /> Not mentioned
          </span>
          <span className="text-muted">Illustration · hover a dot</span>
        </div>
      </div>
    </div>
  );
}
