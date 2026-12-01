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
    title: "Audit Technical AI-Readiness",
    userDoes: "Enter your domain, brand name, and competitors.",
    systemDoes:
      "Inspects robots.txt for OAI-SearchBot/PerplexityBot/ClaudeBot, validates JSON-LD & /llms.txt, and optionally runs a headless Chrome JS-vs-HTML diff.",
    result: "A 0–100 Readiness Score with exact crawler and rendering blockers.",
  },
  {
    step: "02",
    title: "Probe Grounded AI Engines",
    userDoes: "Supply 3–10 buyer-intent prompts or use auto-generated category questions.",
    systemDoes:
      "Queries Gemini Search Grounding, Perplexity Sonar, and OpenAI Web Search concurrently (with 24h prompt caching to control API spend).",
    result: "Share-of-voice rankings, hallucination alerts, and every cited third-party URL.",
  },
  {
    step: "03",
    title: "Deploy Fixes & Seed Citations",
    userDoes: "Work through the Action Plan and pitch targets in the Outreach CRM.",
    systemDoes:
      "Produces /llms.txt, Organization/SoftwareApplication/FAQPage JSON-LD, Answer-First H2 rewrites, and a branded PDF Gap Report.",
    result: "Concrete on-site and off-site changes you can ship in days, not quarters.",
  },
];

export function WorkflowSection() {
  const reducedMotion = usePrefersReducedMotion();
  const listRef = useRef<HTMLOListElement | null>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const progressRef = useRef(0);
  const invalidateRef = useRef<(() => void) | null>(null);
  const [active, setActive] = useState(0);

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
    <section id="how-it-works" className="border-t border-line bg-surface py-20 sm:py-24">
      <Container>
        <div className="max-w-2xl">
          <h2 className="font-display text-[34px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[42px]">
            From diagnostic scan to deployable fixes in one workflow.
          </h2>
        </div>

        <div className="mt-12 grid gap-10 lg:grid-cols-12">
          {/* Scene: above the list on tablets, held beside it on desktop */}
          <div className="hidden md:block lg:order-2 lg:col-span-5">
            <div className="lg:sticky lg:top-28">
              <DynamicScrollWorkflowScene
                activeStep={active}
                progressRef={progressRef}
                invalidateRef={invalidateRef}
              />
              <ol className="mt-3 flex items-center justify-center gap-2" aria-hidden>
                {STEPS.map((item, i) => (
                  <li
                    key={item.step}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      i === active ? "w-6 bg-accent" : "w-1.5 bg-line"
                    }`}
                  />
                ))}
              </ol>
            </div>
          </div>

          <ol ref={listRef} className="divide-y divide-line border-y border-line lg:order-1 lg:col-span-7">
            {STEPS.map((item, i) => {
              const isActive = reducedMotion || i === active;
              return (
                <li
                  key={item.step}
                  ref={(el) => {
                    stepRefs.current[i] = el;
                  }}
                  aria-current={!reducedMotion && i === active ? "step" : undefined}
                  className={`py-8 transition-opacity duration-300 lg:py-14 ${
                    isActive ? "opacity-100" : "lg:opacity-40"
                  }`}
                >
                  <div className="flex items-baseline gap-4">
                    <span className="font-mono text-[13px] font-semibold text-accent">{item.step}</span>
                    <h3 className="text-[20px] font-medium text-ink">{item.title}</h3>
                  </div>

                  <div className="mt-5 grid gap-5 sm:grid-cols-3">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-muted">Input</div>
                      <p className="mt-1.5 break-words text-[14px] leading-relaxed text-ink-2">{item.userDoes}</p>
                    </div>
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-muted">Engine</div>
                      <p className="mt-1.5 break-words text-[14px] leading-relaxed text-ink-2">{item.systemDoes}</p>
                    </div>
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-muted">Output</div>
                      <p className="mt-1.5 break-words text-[14px] leading-relaxed text-ink">{item.result}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </Container>
    </section>
  );
}
