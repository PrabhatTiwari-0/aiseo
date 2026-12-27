"use client";

import { useEffect, useRef } from "react";
import { Container } from "@/components/layout/Container";
import { useReadingStep } from "./useReadingStep";

const steps = [
  {
    title: "Inspect the original page",
    body: "A visitor wants to know what Kova costs. The price is there, but the heading gives them no clue where to look.",
    label: "Original page",
    heading: "The essentials",
    copy: "For small teams, the Starter plan is $29 a month.",
  },
  {
    title: "Make the answer explicit",
    body: "Use the question your customer would ask as the heading. Put the answer directly underneath it.",
    label: "Suggested edit",
    heading: "How much does Kova cost?",
    copy: "Kova Starter costs $29 per month for small teams.",
  },
  {
    title: "Verify the published fix",
    body: "Run a fresh check after publishing. Confirm that the heading and price are present in the HTML a crawler receives.",
    label: "Example recheck",
    heading: "Heading and price found",
    copy: "The page contains both the question and the $29 monthly price. AI recommendations need a separate check.",
  },
];

function Example({ index }: { index: number }) {
  const step = steps[index];
  return (
    <div className="audit-sheet reading-frame">
      <header><span className="sheet-label">Kova / Pricing</span><strong className="text-sm">{step.label}</strong></header>
      <p className="mt-7 text-2xl font-semibold leading-tight tracking-tight">{step.heading}</p>
      <p className="mt-3 leading-relaxed">{step.copy}</p>
    </div>
  );
}

export function WorkflowSection() {
  const { active, list } = useReadingStep();
  const stage = useRef<HTMLDivElement>(null);
  const previous = useRef(0);
  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const media = window.matchMedia("(min-width: 1024px) and (min-height: 560px) and (prefers-reduced-motion: no-preference)");
    let dispose: (() => void) | undefined;
    let stopped = false;
    const animate = async () => {
      dispose?.();
      if (!media.matches) return;
      const { gsap } = await import("gsap");
      if (stopped || !media.matches) return;
      const context = gsap.context(() => {
        gsap.from(".reading-frame", { y: 12, rotationX: -5, transformPerspective: 850, duration: 0.38, ease: "power2.out", clearProps: "transform" });
        gsap.fromTo(".reading-progress", {scaleX: previous.current}, {scaleX: (active + 1) / steps.length, duration: 0.38, ease: "power2.out"});
        previous.current = (active + 1) / steps.length;
      }, node);
      dispose = () => context.revert();
    };
    media.addEventListener("change", animate);
    void animate();
    return () => {
      stopped = true;
      media.removeEventListener("change", animate);
      dispose?.();
    };
  }, [active]);
  return (
    <section id="how-it-works" className="border-t border-line py-12 lg:py-20">
      <Container>
        <p className="mb-3 font-mono text-xs uppercase tracking-widest text-success-ink">Worked example · Kova CRM</p>
        <h2 className="text-4xl font-medium tracking-tight sm:text-5xl">How the audit works</h2>
        <div className="mt-8 grid gap-x-16 lg:grid-cols-2">
          <ol ref={list}>
            {steps.map((step, i) => (
              <li key={step.title} className="reading-step border-t border-line py-7" data-current={i === active}>
                <span className="font-mono text-sm text-success-ink">0{i + 1} / 03</span>
                <h3 className="mb-3 mt-4 text-2xl font-medium tracking-tight sm:text-3xl">{step.title}</h3>
                <p className="max-w-md leading-relaxed text-ink-2">{step.body}</p>
                <div className="reading-inline mt-6"><Example index={i} /></div>
              </li>
            ))}
          </ol>
          <div ref={stage} className="reading-stage" aria-hidden="true">
            <div className="mb-3 h-1 overflow-hidden rounded-full bg-line">
              <div className="reading-progress h-full origin-left bg-accent" style={{ transform: "scaleX(0)" }} />
            </div>
            <Example key={active} index={active} />
          </div>
        </div>
      </Container>
    </section>
  );
}
