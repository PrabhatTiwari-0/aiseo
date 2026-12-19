"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Check, Sparkles, UserRound, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { usePrefersReducedMotion } from "@/components/three/useScenePalette";

gsap.registerPlugin(ScrollTrigger);

/**
 * "Why GEO" told as a five-scene scroll story. On desktop the step text scrolls past a
 * sticky frame that changes scene; on phones and with reduced motion every scene is a
 * still frame under its step. Illustrative only: generic names, no real data.
 */

const QUESTION = "What's the best invoicing tool for freelancers under $15/mo?";

const STEPS = [
  {
    kicker: "01 · Buyer asks AI",
    title: "Your buyer skips search results.",
    body: `They ask one specific question: “${QUESTION}”`,
  },
  {
    kicker: "02 · Answer is a shortlist",
    title: "Three names. Yours isn't there.",
    body: "You miss the shortlist, and Search Console never shows it.",
  },
  {
    kicker: "03 · Never saw you",
    title: "AI couldn't read your fit.",
    body: "Fetchers skip heavy JavaScript, blocked bots, and hidden pricing.",
  },
  {
    kicker: "04 · Actionable fixes",
    title: "Every gap ordered by impact.",
    body: "Audit crawlers, probe engines, and ship ready-made fixes.",
  },
  {
    kicker: "05 · Make the shortlist",
    title: "Ship, verify, re-scan.",
    body: "Deploy fixes, verify live, and track your rank.",
  },
];

// ---------------------------------------------------------------------------------------
// Scene frames (plain markup; the stage animates elements marked data-anim / data-type / data-count)
// ---------------------------------------------------------------------------------------

function FrameShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[12px] border border-line bg-surface shadow-quiet-lg">
      <div className="flex items-center gap-2 border-b border-line bg-subtle px-4 py-2.5 text-[12px] font-medium text-ink-2">
        <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden />
        {title}
      </div>
      <div className="flex-1 space-y-3 p-4">{children}</div>
    </div>
  );
}

function RankRow({ rank, name, you = false }: { rank: number; name: string; you?: boolean }) {
  return (
    <div
      data-anim
      className={`flex items-center gap-3 rounded-[8px] border px-3 py-2 text-[13px] ${
        you ? "border-success/40 bg-success/10 font-semibold text-success-ink" : "border-line bg-canvas text-ink"
      }`}
    >
      <span className="font-mono text-[11px] text-ink-2">#{rank}</span>
      {name}
      {you && <span className="ml-auto text-[11px] font-medium">(you)</span>}
    </div>
  );
}

function SceneAsk() {
  return (
    <FrameShell title="AI assistant">
      <div className="flex justify-end">
        <div className="flex max-w-[85%] items-start gap-2">
          <p className="rounded-[12px] rounded-tr-[4px] bg-accent px-3 py-2 text-[13px] leading-snug text-accent-fg">
            <span data-type={QUESTION}>{QUESTION}</span>
          </p>
          <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line bg-canvas">
            <UserRound className="h-3.5 w-3.5 text-muted" aria-hidden />
          </span>
        </div>
      </div>
      <div data-anim className="flex items-center gap-1.5 text-[12px] text-muted">
        <span className="flex gap-1">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted" />
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted [animation-delay:150ms]" />
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted [animation-delay:300ms]" />
        </span>
        Searching the web…
      </div>
    </FrameShell>
  );
}

function SceneShortlist() {
  return (
    <FrameShell title="AI assistant">
      <p data-anim className="text-[13px] text-ink-2">
        For freelancers on a budget, the top options are:
      </p>
      <RankRow rank={1} name="Competitor A" />
      <RankRow rank={2} name="Competitor B" />
      <RankRow rank={3} name="Competitor C" />
      <div
        data-anim
        className="flex items-center gap-2 rounded-[8px] border border-dashed border-error/50 px-3 py-2 text-[13px] font-medium text-error-ink"
      >
        <X className="h-3.5 w-3.5" aria-hidden /> YourBrand: not mentioned
      </div>
    </FrameShell>
  );
}

function SceneBlind() {
  const findings = [
    "GPTBot blocked by robots.txt",
    "Pricing only appears after JavaScript runs",
    "No FAQ structured data to quote",
  ];
  return (
    <FrameShell title="What the AI could see on yourbrand.com">
      {findings.map((f) => (
        <div data-anim key={f} className="flex items-center gap-2 text-[13px] text-ink">
          <span className="flex h-5 w-5 items-center justify-center rounded-full border-[1.5px] border-error text-error">
            <X className="h-3 w-3" aria-hidden />
          </span>
          {f}
        </div>
      ))}
      <div data-anim className="pt-2">
        <div className="text-[12px] text-ink-2">Where it read about the category instead:</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {["Review site", "Forum thread", "Comparison blog"].map((s) => (
            <span key={s} className="rounded-[6px] border border-line bg-canvas px-2 py-0.5 text-[12px] text-ink">
              {s}
            </span>
          ))}
        </div>
        <div className="mt-1.5 text-[12px] text-ink-2">Your competitors are listed there. You aren&apos;t.</div>
      </div>
    </FrameShell>
  );
}

function SceneFix() {
  const items = [
    ["Let AI crawlers into your site", "+7"],
    ["Show pricing in the HTML", "+17"],
    ["Publish an /llms.txt file", "+15"],
  ];
  return (
    <FrameShell title="OpticGEO action plan">
      {items.map(([label, pts]) => (
        <div data-anim key={label} className="flex items-center gap-2.5 rounded-[8px] border border-line bg-canvas px-3 py-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-success text-accent-fg">
            <Check className="h-3 w-3" aria-hidden />
          </span>
          <span className="text-[13px] text-ink">{label}</span>
          <span className="ml-auto font-mono text-[12px] text-success-ink">{pts}</span>
        </div>
      ))}
      <div data-anim className="rounded-[8px] border border-line px-3 py-2.5">
        <div className="flex items-baseline justify-between text-[12px] text-ink-2">
          <span>Site readiness</span>
          <span className="text-[20px] font-semibold text-ink">
            <span data-count-from="45" data-count-to="84">84</span>
            <span className="text-[12px] font-normal text-muted">/100</span>
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-success/15">
          <div data-bar className="h-full w-[84%] rounded-full bg-success" />
        </div>
      </div>
    </FrameShell>
  );
}

function SceneShortlisted() {
  return (
    <FrameShell title="AI assistant">
      <p data-anim className="text-[13px] text-ink-2">
        For freelancers on a budget, the top options are:
      </p>
      <RankRow rank={1} name="YourBrand" you />
      <RankRow rank={2} name="Competitor A" />
      <RankRow rank={3} name="Competitor B" />
      <div data-anim className="flex items-center gap-1.5 text-[12px] text-success-ink">
        <Check className="h-3.5 w-3.5" aria-hidden /> Pricing quoted correctly from yourbrand.com
      </div>
    </FrameShell>
  );
}

const SCENES = [SceneAsk, SceneShortlist, SceneBlind, SceneFix, SceneShortlisted];

// ---------------------------------------------------------------------------------------

function animateScene(scene: HTMLElement) {
  const tl = gsap.timeline();
  tl.fromTo(scene, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: "power2.out" });
  const items = scene.querySelectorAll("[data-anim]");
  if (items.length) {
    tl.fromTo(items, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.32, stagger: 0.12, ease: "power2.out" }, 0.15);
  }
  scene.querySelectorAll<HTMLElement>("[data-type]").forEach((el) => {
    const text = el.dataset.type ?? "";
    const typed = { n: 0 };
    el.textContent = "";
    tl.to(typed, { n: text.length, duration: Math.min(1.6, text.length * 0.025), ease: "none", onUpdate: () => {
      el.textContent = text.slice(0, Math.round(typed.n));
    } }, 0.2);
  });
  scene.querySelectorAll<HTMLElement>("[data-count-to]").forEach((el) => {
    const from = Number(el.dataset.countFrom ?? 0);
    const to = Number(el.dataset.countTo ?? 0);
    const counter = { v: from };
    el.textContent = String(from);
    tl.to(counter, { v: to, duration: 1, ease: "power2.out", onUpdate: () => {
      el.textContent = String(Math.round(counter.v));
    } }, 0.5);
  });
  scene.querySelectorAll<HTMLElement>("[data-bar]").forEach((el) => {
    tl.fromTo(el, { scaleX: 0.45 / 0.84, transformOrigin: "left center" }, { scaleX: 1, duration: 1, ease: "power2.out" }, 0.5);
  });
  return tl;
}

export function GeoStory() {
  const reducedMotion = usePrefersReducedMotion();
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(0);
  const current = useRef<gsap.core.Timeline | null>(null);

  // The step crossing the middle of the screen drives the stage.
  useEffect(() => {
    if (reducedMotion) return;
    const ctx = gsap.context(() => {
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

  // Swap scenes: fade the old one out, play the new one's entrance.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || reducedMotion) return;
    const scenes = [...stage.querySelectorAll<HTMLElement>("[data-scene]")];
    current.current?.kill();
    scenes.forEach((scene, i) => {
      if (i !== active) gsap.to(scene, { autoAlpha: 0, duration: 0.2, overwrite: true });
    });
    current.current = animateScene(scenes[active]);
  }, [active, reducedMotion]);

  return (
    <div className="mt-12 grid gap-10 lg:grid-cols-12">
      <ol className="lg:col-span-5">
        {STEPS.map((step, i) => {
          const Scene = SCENES[i];
          const isActive = reducedMotion || i === active;
          return (
            <li
              key={step.kicker}
              ref={(el) => {
                stepRefs.current[i] = el;
              }}
              aria-current={!reducedMotion && i === active ? "step" : undefined}
              className={`py-6 ${
                reducedMotion ? "" : "lg:flex lg:min-h-[38vh] lg:flex-col lg:justify-center"
              }`}
            >
              {/* Inactive steps step down a colour tier instead of fading, so they stay readable (≥4.5:1). */}
              <div
                className={`text-[12px] uppercase tracking-wider transition-colors duration-300 ${
                  isActive ? "text-accent" : "text-accent lg:text-muted"
                }`}
              >
                {step.kicker}
              </div>
              <h2
                className={`mt-2 text-[24px] font-medium leading-tight transition-colors duration-300 ${
                  isActive ? "text-ink" : "text-ink lg:text-ink-2"
                }`}
              >
                {step.title}
              </h2>
              <p
                className={`mt-2 hidden text-[15px] leading-relaxed transition-colors duration-300 lg:block ${
                  isActive ? "text-ink-2" : "text-muted"
                }`}
              >
                {step.body}
              </p>
              {/* Still frame under each step on phones (and everywhere with reduced motion). */}
              <div className={`mt-5 h-[310px] ${reducedMotion ? "" : "lg:hidden"}`} aria-hidden>
                <Scene />
              </div>
            </li>
          );
        })}
      </ol>

      {!reducedMotion && (
        <div className="hidden lg:col-span-7 lg:block">
          <div className="sticky top-[calc(50vh-170px)]" aria-hidden>
            <div ref={stageRef} className="relative h-[310px]">
              {SCENES.map((Scene, i) => (
                <div
                  key={i}
                  data-scene
                  className="absolute inset-0"
                  style={{ visibility: i === 0 ? "visible" : "hidden", opacity: i === 0 ? 1 : 0 }}
                >
                  <Scene />
                </div>
              ))}
            </div>
            <ol className="mt-3 flex items-center justify-center gap-2">
              {STEPS.map((step, i) => (
                <li
                  key={step.kicker}
                  className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${i === active ? "w-6 bg-accent" : "w-1.5 bg-line"}`}
                />
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
