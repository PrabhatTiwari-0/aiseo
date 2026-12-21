"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef, useState } from "react";

import { Container } from "@/components/layout/Container";
import { DynamicScrollWorkflowScene } from "@/components/three/DynamicScenes";
import { usePrefersReducedMotion } from "@/components/three/useScenePalette";

gsap.registerPlugin(ScrollTrigger);

const STEPS = [
  {
    step: "01",
    title: "Check if AI can read you",
    summary:
      "Checks AI bots, JavaScript rendering, structured data, and /llms.txt, and whether your pages answer questions in a way AI can quote.",
    badge: "0–100",
  },
  {
    step: "02",
    title: "Ask AI what your buyers ask",
    summary: "See who gets recommended, at what position, and which sites AI cites.",
    badge: "Up to 3 engines",
  },
  {
    step: "03",
    title: "Fix it and get cited",
    summary: "Ship copy-paste fixes, verify live, and pitch the sites AI trusts.",
    badge: "Copy & paste",
  },
];

export function WorkflowSection() {
  const reducedMotion = usePrefersReducedMotion();
  const listRef = useRef<HTMLOListElement | null>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const progressRef = useRef(0);
  const invalidateRef = useRef<(() => void) | null>(null);
  const [active, setActive] = useState(0);
  // The scene is desktop-only. Don't mount it on phones at all: CSS-hiding it would still
  // download three.js and open a WebGL context nobody sees.
  const [showScene, setShowScene] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    setShowScene(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setShowScene(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion || !listRef.current) {
      progressRef.current = 0.5;
      invalidateRef.current?.();
      return;
    }
    const ctx = gsap.context(() => {
      // Scene progress follows the step list while the scene card stays in view.
      ScrollTrigger.create({
        trigger: listRef.current,
        start: "top 65%",
        end: "bottom 55%",
        scrub: 0.4,
        onUpdate: (self) => {
          progressRef.current = self.progress;
          invalidateRef.current?.();
        },
      });
      // The step crossing the middle of the screen is the active one.
      stepRefs.current.forEach((el, i) => {
        if (!el) return;
        ScrollTrigger.create({
          trigger: el,
          start: "top 60%",
          end: "bottom 60%",
          onToggle: (self) => {
            if (self.isActive) setActive(i);
          },
        });
      });
    });
    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <section id="how-it-works" data-scene className="relative isolate border-t border-line/60 py-20 sm:py-28">
      <Container>
        <div data-reveal="focus" className="max-w-2xl">
          <h2 className="font-display text-[32px] font-medium leading-[1.08] tracking-[-0.035em] text-ink sm:text-[42px]">
            From diagnostic scan to deployable fixes in one workflow.
          </h2>
        </div>

        <div className="mt-10 grid items-start gap-10 lg:grid-cols-12">
          {/* Scene: sticky isometric flyover on desktop */}
          <div className="hidden md:block lg:order-2 lg:col-span-6">
            <div className="lg:sticky lg:top-24">
              {showScene && (
                <DynamicScrollWorkflowScene
                  activeStep={active}
                  progressRef={progressRef}
                  invalidateRef={invalidateRef}
                />
              )}
              <ol className="mt-3 flex items-center justify-center gap-2" aria-hidden>
                {STEPS.map((item, i) => (
                  <li
                    key={item.step}
                    className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${
                      i === active ? "w-6 bg-accent" : "w-1.5 bg-line"
                    }`}
                  />
                ))}
              </ol>
            </div>
          </div>

          <ol ref={listRef} data-reveal-stagger className="divide-y divide-line/70 border-y border-line/70 lg:order-1 lg:col-span-6">
            {STEPS.map((item, i) => {
              // Steps stay full contrast (dimming made them unreadable); the dots and the
              // scene show which step is active.
              return (
                <li
                  key={item.step}
                  ref={(el) => {
                    stepRefs.current[i] = el;
                  }}
                  aria-current={!reducedMotion && i === active ? "step" : undefined}
                  className="py-8 lg:py-12"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-baseline gap-3">
                      <span className="text-[13px] font-semibold text-accent">{item.step}</span>
                      <h3 className="text-[20px] font-medium text-ink">{item.title}</h3>
                    </div>
                    <span className="rounded-[6px] border border-line bg-canvas px-2 py-0.5 text-[11px] text-ink-2">
                      {item.badge}
                    </span>
                  </div>
                  <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{item.summary}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </Container>
    </section>
  );
}
