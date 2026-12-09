"use client";

import { ChevronDown, Compass, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { OrbitModel, TourStep } from "@/lib/answerOrbit";
import { useAiseoStore } from "@/store/useAiseoStore";

const TOUR_SEEN_KEY = "aiseo.orbitTourSeen";
const PANEL_OPEN_KEY = "aiseo.orbitGuideOpen";

function readFlag(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeFlag(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the guide still works, it just won't remember.
  }
}

function Swatch({ kind }: { kind: "you" | "other" | "missing" | "site" }) {
  if (kind === "missing")
    return <span className="mt-1 h-3 w-3 shrink-0 rounded-full border-[3px] border-error" aria-hidden />;
  if (kind === "site")
    return <span className="mt-1 h-2.5 w-2.5 shrink-0 rotate-45 bg-warning" aria-hidden />;
  return (
    <span
      className={`mt-1 h-3 w-3 shrink-0 rounded-full ${kind === "you" ? "bg-success" : "bg-muted"}`}
      aria-hidden
    />
  );
}

/** "How to read this" panel + guided tour, both narrated with the scan's own numbers. */
export function OrbitGuide({ model, steps }: { model: OrbitModel; steps: TourStep[] }) {
  const tourStep = useAiseoStore((s) => s.orbitTourStep);
  const setTourStep = useAiseoStore((s) => s.setOrbitTourStep);
  const [open, setOpen] = useState(true);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const ins = model.insights;

  useEffect(() => {
    // On small screens the panel would cover the whole scene, so it starts collapsed there.
    const saved = readFlag(PANEL_OPEN_KEY);
    setOpen(saved ? saved === "1" : window.innerWidth >= 768);
    // First visit: start the tour once the scene has had a moment to frame itself.
    if (!readFlag(TOUR_SEEN_KEY)) {
      const id = window.setTimeout(() => setTourStep(0), 700);
      return () => window.clearTimeout(id);
    }
  }, [setTourStep]);

  // Leaving the view ends the tour.
  useEffect(() => () => setTourStep(null), [setTourStep]);

  const endTour = () => {
    writeFlag(TOUR_SEEN_KEY, "1");
    // They've just had it explained; keep the scene clear. The panel can be reopened.
    writeFlag(PANEL_OPEN_KEY, "0");
    setOpen(false);
    setTourStep(null);
    useAiseoStore.getState().triggerCameraPreset("iso");
  };

  useEffect(() => {
    if (tourStep === null) return;
    nextRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") endTour();
      if (e.key === "ArrowRight") setTourStep(Math.min(steps.length - 1, (tourStep ?? 0) + 1));
      if (e.key === "ArrowLeft") setTourStep(Math.max(0, (tourStep ?? 0) - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tourStep, steps.length]);

  const togglePanel = () => {
    setOpen((v) => {
      writeFlag(PANEL_OPEN_KEY, v ? "0" : "1");
      return !v;
    });
  };

  if (tourStep !== null && steps[tourStep]) {
    const step = steps[tourStep];
    const last = tourStep === steps.length - 1;
    return (
      <div
        className="pointer-events-auto absolute left-3 top-3 z-20 w-[min(340px,calc(100%-24px))] animate-rise rounded-[12px] border border-line bg-surface/95 p-4 shadow-quiet-lg backdrop-blur-md"
        role="dialog"
        aria-label="Guided tour of the Answer Orbit"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-muted">
            Step {tourStep + 1} of {steps.length}
          </span>
          <button
            type="button"
            onClick={endTour}
            aria-label="Close tour"
            className="rounded-[6px] p-1 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <h3 className="mt-1 text-[15px] font-semibold text-ink">{step.title}</h3>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-2" aria-live="polite">
          {step.body}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex gap-1" aria-hidden>
            {steps.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${i === tourStep ? "w-4 bg-accent" : "w-1.5 bg-line"}`}
              />
            ))}
          </div>
          <div className="flex gap-1.5">
            {tourStep > 0 && (
              <button
                type="button"
                onClick={() => setTourStep(tourStep - 1)}
                className="rounded-[6px] border border-line px-2.5 py-1 text-[12px] font-medium text-ink-2 hover:bg-subtle hover:text-ink"
              >
                Back
              </button>
            )}
            <button
              ref={nextRef}
              type="button"
              onClick={() => (last ? endTour() : setTourStep(tourStep + 1))}
              className="rounded-control border border-line bg-canvas px-3 py-1 text-caption font-medium text-ink transition-colors hover:bg-neutral-subtle"
            >
              {last ? "Done" : "Next"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      className="pointer-events-auto absolute left-3 top-3 z-20 w-[min(320px,calc(100%-24px))] rounded-[12px] border border-line bg-surface/95 shadow-quiet backdrop-blur-md"
      aria-labelledby="orbit-guide-heading"
    >
      <button
        type="button"
        onClick={togglePanel}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
      >
        <span id="orbit-guide-heading" className="text-[13px] font-semibold text-ink">
          How to read this
        </span>
        <ChevronDown className={`h-4 w-4 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open && (
        <div className="space-y-2.5 border-t border-line px-4 pb-4 pt-3 text-[12px] leading-snug text-ink-2">
          <div className="flex gap-2">
            <Swatch kind="you" />
            <p>
              <strong className="text-ink">Green dot = {ins.brandName}.</strong> Mentioned in {ins.mentioned} of{" "}
              {ins.answers} answers, #1 in {ins.rankedFirst}.
            </p>
          </div>
          <div className="flex gap-2">
            <Swatch kind="other" />
            <p>
              <strong className="text-ink">Closer to the centre = ranked higher.</strong> Grey dots are other brands;
              rings mark #1, #2, #3 and #4+.
            </p>
          </div>
          <div className="flex gap-2">
            <Swatch kind="missing" />
            <p>
              <strong className="text-ink">Red ring on the edge = not mentioned.</strong>{" "}
              {ins.missing
                ? `${ins.brandName} is missing from ${ins.missing} answer${ins.missing === 1 ? "" : "s"}.`
                : `${ins.brandName} appears in every answer.`}
            </p>
          </div>
          <p className="pl-5">
            <strong className="text-ink">Each slice is one buyer question</strong>
            {ins.engines > 1 ? "; each level is one AI engine." : "."} Lines from the centre are individual answers.
          </p>
          {ins.domainCount > 0 && (
            <div className="flex gap-2">
              <Swatch kind="site" />
              <p>
                <strong className="text-ink">Diamonds = websites AI quoted</strong>, bigger = quoted more. Amber ones
                only appear in answers you&apos;re missing from.
                {ins.topDomain ? ` Most quoted: ${ins.topDomain.domain} (${ins.topDomain.count}×).` : ""}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => setTourStep(0)}
            className="mt-1 inline-flex items-center gap-1.5 rounded-[6px] border border-line bg-canvas px-2.5 py-1.5 text-[12px] font-medium text-ink hover:bg-subtle"
          >
            <Compass className="h-3.5 w-3.5 text-accent" aria-hidden />
            Take the 30-second tour
          </button>
        </div>
      )}
    </section>
  );
}
