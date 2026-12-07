"use client";

import gsap from "gsap";
import { ScanSearch } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { usePrefersReducedMotion } from "@/components/three/useScenePalette";

/**
 * "X-ray" hero: a normal-looking website, with the AI crawler's view of the same page
 * underneath. A lens that follows the cursor (or tours the findings by itself) reveals it.
 * Illustrative only: a generic site, not anyone's scan.
 */

type Tone = "bad" | "warn" | "good";
interface Region {
  id: string;
  rows: string; // CSS grid-row
  human: ReactNode;
  crawler: { tone: Tone; label: string; code: string };
}

const TONE: Record<Tone, string> = { bad: "#E37B7B", warn: "#E0A75E", good: "#6FBF8E" };
const TONE_MARK: Record<Tone, string> = { bad: "✕", warn: "!", good: "✓" };

const REGIONS: Region[] = [
  {
    id: "nav",
    rows: "1",
    human: (
      <div className="flex h-full items-center justify-between px-4">
        <span className="text-[13px] font-semibold text-ink">YourBrand</span>
        <span className="flex gap-3 text-[11px] text-ink-2">
          <span>Product</span>
          <span>Pricing</span>
          <span>FAQ</span>
        </span>
      </div>
    ),
    crawler: { tone: "bad", label: "GPTBot blocked by robots.txt", code: "User-agent: GPTBot · Disallow: /" },
  },
  {
    id: "headline",
    rows: "2",
    human: (
      <div className="flex h-full flex-col justify-center px-4">
        <div className="font-display text-[22px] leading-tight text-ink">Invoicing that pays you faster.</div>
        <div className="mt-1 text-[12px] text-ink-2">Send invoices in a minute. Get paid on time.</div>
        <span className="mt-2 w-max rounded-[6px] bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-fg">
          Start free trial
        </span>
      </div>
    ),
    crawler: { tone: "good", label: "Headline readable in raw HTML", code: "<h1>Invoicing that pays you faster.</h1>" },
  },
  {
    id: "pricing",
    rows: "3",
    human: (
      <div className="grid h-full grid-cols-2 gap-2 px-4 py-2">
        {[
          ["Starter", "$12"],
          ["Pro", "$29"],
        ].map(([plan, price]) => (
          <div key={plan} className="rounded-[8px] border border-line bg-canvas p-2">
            <div className="text-[11px] text-ink-2">{plan}</div>
            <div className="text-[18px] font-semibold text-ink">
              {price}
              <span className="text-[11px] font-normal text-muted">/mo</span>
            </div>
          </div>
        ))}
      </div>
    ),
    crawler: {
      tone: "bad",
      label: "Pricing needs JavaScript: AI sees nothing",
      code: '<div id="pricing-root"></div>',
    },
  },
  {
    id: "faq",
    rows: "4",
    human: (
      <div className="flex h-full flex-col justify-center gap-1 px-4">
        {["How much does it cost?", "Can I cancel anytime?"].map((q) => (
          <div key={q} className="flex justify-between rounded-[6px] border border-line px-2 py-1 text-[11px] text-ink">
            {q}
            <span className="text-muted">+</span>
          </div>
        ))}
      </div>
    ),
    crawler: { tone: "warn", label: "No FAQ structured data", code: '<script type="application/ld+json"> missing' },
  },
  {
    id: "footer",
    rows: "5",
    human: (
      <div className="flex h-full items-center justify-between border-t border-line px-4 text-[10px] text-muted">
        <span>© YourBrand</span>
        <span>Privacy · Terms</span>
      </div>
    ),
    crawler: { tone: "bad", label: "No /llms.txt guide for AI", code: "GET /llms.txt → 404" },
  },
];

// Rows must add up to the page area below the 34px browser bar (340 - 34 = 306px).
const GRID = "grid h-full grid-rows-[34px_100px_80px_62px_30px]";
const LENS_RADIUS = 104;

export function XRayHero() {
  const reducedMotion = usePrefersReducedMotion();
  const cardRef = useRef<HTMLDivElement | null>(null);
  // Lens coordinates are relative to the page area below the browser chrome (where the mask applies).
  const contentRef = useRef<HTMLDivElement | null>(null);
  const regionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lens = useRef({ x: 0, y: 0, r: 0 });
  const tour = useRef<gsap.core.Timeline | null>(null);
  const resumeTimer = useRef<number | null>(null);
  const [fullView, setFullView] = useState(false);

  // Write the lens position into CSS variables (no React re-render per frame).
  const paint = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--lx", `${lens.current.x}px`);
    el.style.setProperty("--ly", `${lens.current.y}px`);
    el.style.setProperty("--lr", `${lens.current.r}px`);
  };

  const regionCentre = (i: number) => {
    const card = contentRef.current?.getBoundingClientRect();
    const r = regionRefs.current[i]?.getBoundingClientRect();
    if (!card || !r) return { x: 0, y: 0 };
    return { x: r.left - card.left + r.width / 2, y: r.top - card.top + r.height / 2 };
  };

  // Self-guided tour: the lens visits each finding so the effect is discoverable.
  const startTour = () => {
    if (reducedMotion) return;
    tour.current?.kill();
    const tl = gsap.timeline({ repeat: -1, onUpdate: paint });
    tl.to(lens.current, { r: LENS_RADIUS * 0.85, duration: 0.5, ease: "power2.out" }, 0);
    REGIONS.forEach((_, i) => {
      const c = regionCentre(i);
      tl.to(lens.current, { x: c.x, y: c.y, duration: 1.1, ease: "power2.inOut" });
      tl.to({}, { duration: 1.2 }); // hold so the finding can be read
    });
    tour.current = tl;
  };

  useEffect(() => {
    const first = regionCentre(0);
    lens.current = { x: first.x, y: first.y, r: 0 };
    paint();
    const id = window.setTimeout(startTour, 600);
    return () => {
      window.clearTimeout(id);
      if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
      tour.current?.kill();
      gsap.killTweensOf(lens.current);
    };
  }, [reducedMotion]);

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return; // touch keeps the tour
    const card = contentRef.current?.getBoundingClientRect();
    if (!card) return;
    if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
    resumeTimer.current = null;
    tour.current?.kill();
    tour.current = null;
    const x = e.clientX - card.left;
    const y = e.clientY - card.top;
    if (reducedMotion) {
      lens.current = { x, y, r: LENS_RADIUS };
      paint();
      return;
    }
    gsap.to(lens.current, { x, y, r: LENS_RADIUS, duration: 0.25, ease: "power3.out", overwrite: true, onUpdate: paint });
  };

  const onPointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    if (reducedMotion) {
      lens.current.r = 0;
      paint();
      return;
    }
    // Shrink away, then pick the tour back up after a short pause (not instantly).
    gsap.to(lens.current, {
      r: 0,
      duration: 0.3,
      ease: "power2.in",
      overwrite: true,
      onUpdate: paint,
      onComplete: () => {
        resumeTimer.current = window.setTimeout(startTour, 1200);
      },
    });
  };

  const crawlerMask = fullView
    ? undefined
    : "radial-gradient(circle var(--lr) at var(--lx) var(--ly), #000 97%, transparent 100%)";

  return (
    <figure className="m-0">
      <div
        ref={cardRef}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        className="relative h-[340px] w-full cursor-crosshair select-none overflow-hidden rounded-[12px] border border-line bg-surface shadow-quiet-lg"
        aria-hidden
      >
        {/* Browser chrome */}
        <div className="flex h-[34px] items-center gap-2 border-b border-line bg-subtle px-3">
          <span className="flex gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-line" />
            <span className="h-2.5 w-2.5 rounded-full bg-line" />
            <span className="h-2.5 w-2.5 rounded-full bg-line" />
          </span>
          <span className="ml-2 rounded-[6px] bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-2">
            yourbrand.com
          </span>
        </div>

        <div ref={contentRef} className="absolute inset-x-0 bottom-0 top-[34px]">
          {/* What people see */}
          <div className={GRID} data-xray="page">
            {REGIONS.map((region, i) => (
              <div
                key={region.id}
                ref={(el) => {
                  regionRefs.current[i] = el;
                }}
                style={{ gridRow: region.rows }}
              >
                {region.human}
              </div>
            ))}
          </div>

          {/* What AI crawlers see, revealed through the lens */}
          <div
            data-xray="crawler"
            className={`absolute inset-0 ${GRID} bg-[#121511] font-mono`}
            style={{ WebkitMaskImage: crawlerMask, maskImage: crawlerMask }}
          >
            {REGIONS.map((region) => {
              const color = TONE[region.crawler.tone];
              return (
                <div
                  key={region.id}
                  className="mx-auto flex w-[230px] flex-col items-center justify-center text-center"
                  style={{ gridRow: region.rows }}
                >
                  <div className="flex items-start justify-center gap-1.5 text-[12px] font-semibold leading-tight" style={{ color }}>
                    <span
                      className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px]"
                      style={{ border: `1.5px solid ${color}` }}
                    >
                      {TONE_MARK[region.crawler.tone]}
                    </span>
                    {region.crawler.label}
                  </div>
                  <div className="mt-0.5 w-full truncate text-[10px] leading-tight text-[#9FB09A]">{region.crawler.code}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Lens rim */}
        {!fullView && (
          <div
            className="pointer-events-none absolute rounded-full border-2 border-accent"
            style={{
              left: "calc(var(--lx) - var(--lr))",
              top: "calc(var(--ly) - var(--lr) + 34px)",
              width: "calc(var(--lr) * 2)",
              height: "calc(var(--lr) * 2)",
              boxShadow: "0 0 0 1px rgba(255,255,255,0.6), 0 6px 18px rgba(23,25,22,0.18)",
            }}
          />
        )}
      </div>

      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-2">
        <span>Move your cursor over the page to see it the way AI crawlers do.</span>
        <button
          type="button"
          onClick={() => setFullView((v) => !v)}
          aria-pressed={fullView}
          className="inline-flex items-center gap-1.5 rounded-[6px] border border-line bg-surface px-2.5 py-1 text-[12px] font-medium text-ink hover:bg-subtle"
        >
          <ScanSearch className="h-3.5 w-3.5 text-accent" aria-hidden />
          {fullView ? "Show the normal page" : "Show AI's view"}
        </button>
      </figcaption>

      {/* The same findings as text, for screen readers */}
      <ul className="sr-only">
        {REGIONS.map((r) => (
          <li key={r.id}>{r.crawler.label}</li>
        ))}
      </ul>
    </figure>
  );
}
