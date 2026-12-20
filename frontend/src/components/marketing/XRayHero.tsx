"use client";

import gsap from "gsap";
import { ScanSearch } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { useCountUp } from "@/hooks/useCountUp";
import { usePrefersReducedMotion } from "@/components/three/useScenePalette";
import type { QuickAuditResponse } from "@/types/aiseo";

/**
 * "X-ray" hero: a normal-looking website, with the AI crawler's view of the same page
 * underneath. A lens that follows the cursor (or tours the findings by itself) reveals it.
 */

export type Tone = "bad" | "warn" | "good";
export interface XRayRegion {
  id: string;
  rows: string; // CSS grid-row
  human: ReactNode;
  crawler: { tone: Tone; label: string; code: string };
}

const TONE: Record<Tone, string> = { bad: "#EF4444", warn: "#F59E0B", good: "#10B981" };
const TONE_MARK: Record<Tone, string> = { bad: "✕", warn: "!", good: "✓" };

export const DEFAULT_REGIONS: XRayRegion[] = [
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

// Rows must add up to the page area below the 38px browser bar (340 - 38 = 302px).
const GRID = "grid h-full grid-rows-[34px_96px_76px_62px_34px]";
const LENS_RADIUS = 104;
const LOADING_STATUSES = ["Reading robots.txt…", "Checking raw HTML…", "Inspecting JSON-LD…"];

export function mapQuickAuditToRegions(audit: QuickAuditResponse): XRayRegion[] {
  const searchBots = audit.bots.filter((b) => b.purpose !== "training");
  const pool = searchBots.length > 0 ? searchBots : audit.bots;
  const blocked = pool.filter((b) => !b.allowed);
  const botTone: Tone = blocked.length > 0 ? "bad" : "good";
  const botLabel =
    blocked.length > 0
      ? `${blocked.length} AI search ${blocked.length === 1 ? "bot" : "bots"} blocked (${blocked.slice(0, 2).map((b) => b.name).join(", ")})`
      : `All ${pool.length} audited AI search bots allowed`;
  const botCode =
    blocked.length > 0
      ? `User-agent: ${blocked[0].name} · Disallow: /`
      : "User-agent: * · Allow: /";

  const hasContent = Boolean(audit.title || audit.h1);
  const contentTone: Tone = hasContent && audit.price_visible_in_html ? "good" : hasContent ? "warn" : "bad";
  const contentLabel = !hasContent
    ? "Minimal raw HTML found"
    : audit.price_visible_in_html
      ? "Headline & pricing readable in HTML"
      : "No pricing visible in raw HTML";

  const schemaTone: Tone = audit.jsonld_types.length > 0 ? "good" : "warn";
  const schemaLabel =
    audit.jsonld_types.length > 0
      ? `JSON-LD: ${audit.jsonld_types.slice(0, 3).join(", ")}`
      : "No JSON-LD structured data";

  const llmsTone: Tone = audit.has_llms_txt ? "good" : "bad";
  const llmsLabel = audit.has_llms_txt ? "/llms.txt present" : "No /llms.txt guide for AI";

  let hostname = audit.final_url;
  try {
    hostname = new URL(audit.final_url).hostname.replace(/^www\./, "");
  } catch {
    // keep raw string
  }

  return [
    {
      id: "nav",
      rows: "1",
      human: (
        <div className="flex h-full items-center justify-between gap-3 px-4">
          <span className="truncate text-[13px] font-semibold text-ink">{hostname}</span>
          <span className={`shrink-0 text-[13px] font-semibold ${blocked.length > 0 ? "text-error" : "text-success"}`}>
            {blocked.length > 0 ? `✕ ${blocked.length} blocked` : "✓ Bots allowed"}
          </span>
        </div>
      ),
      crawler: { tone: botTone, label: botLabel, code: botCode },
    },
    {
      id: "headline",
      rows: "2",
      human: (
        <div className="flex h-full min-w-0 flex-col justify-center px-4">
          <div className="truncate font-display text-[19px] leading-tight text-ink">
            {audit.h1 || audit.title || hostname}
          </div>
          <div className="mt-0.5 truncate text-[12px] text-ink-2">
            {audit.title && audit.h1 && audit.title !== audit.h1 ? audit.title : "Live HTML extraction"}
          </div>
        </div>
      ),
      crawler: {
        tone: contentTone,
        label: contentLabel,
        code: audit.h1 ? `<h1>${audit.h1.slice(0, 32)}</h1>` : "<h1> missing",
      },
    },
    {
      id: "pricing",
      rows: "3",
      human: (
        <div className="flex h-full min-w-0 items-center justify-between gap-3 px-4">
          <span className="truncate text-[13px] text-ink-2">Pricing in raw HTML</span>
          <span className={`shrink-0 text-[13px] font-semibold ${audit.price_visible_in_html ? "text-success" : "text-error"}`}>
            {audit.price_visible_in_html ? "✓ Visible" : "✕ Hidden"}
          </span>
        </div>
      ),
      crawler: {
        tone: audit.price_visible_in_html ? "good" : "warn",
        label: audit.price_visible_in_html ? "Pricing visible without JS" : "Pricing hidden or absent in HTML",
        code: audit.price_visible_in_html ? "SSR text extractable" : "No price signal in HTML",
      },
    },
    {
      id: "schema",
      rows: "4",
      human: (
        <div className="flex h-full min-w-0 items-center justify-between gap-3 px-4">
          <span className="shrink-0 text-[13px] text-ink-2">Structured entities</span>
          <span className={`min-w-0 truncate text-[13px] font-semibold ${audit.jsonld_types.length ? "text-success" : "text-error"}`}>
            {audit.jsonld_types.length ? `✓ ${audit.jsonld_types.slice(0, 2).join(", ")}` : "✕ None"}
          </span>
        </div>
      ),
      crawler: {
        tone: schemaTone,
        label: schemaLabel,
        code: audit.jsonld_types.length ? "@type: " + audit.jsonld_types[0] : '<script type="application/ld+json"> missing',
      },
    },
    {
      id: "llms",
      rows: "5",
      human: (
        <div className="flex h-full items-center justify-between gap-3 border-t border-line px-4">
          <span className="text-[13px] text-ink-2">/llms.txt</span>
          <span className={`shrink-0 text-[13px] font-semibold ${audit.has_llms_txt ? "text-success" : "text-error"}`}>
            {audit.has_llms_txt ? "✓ Present" : "✕ Missing"}
          </span>
        </div>
      ),
      crawler: {
        tone: llmsTone,
        label: llmsLabel,
        code: audit.has_llms_txt ? "GET /llms.txt → 200" : "GET /llms.txt → 404",
      },
    },
  ];
}

export function XRayHero({
  regions,
  source = "illustration",
  domainLabel = "yourbrand.com",
  readinessScore,
  loading = false,
}: {
  regions?: XRayRegion[];
  source?: "illustration" | "live";
  domainLabel?: string;
  readinessScore?: number;
  loading?: boolean;
} = {}) {
  const activeRegions = regions ?? DEFAULT_REGIONS;
  const reducedMotion = usePrefersReducedMotion();
  const animatedScore = useCountUp(readinessScore ?? 0, 600);
  const cardRef = useRef<HTMLDivElement | null>(null);
  // Lens coordinates are relative to the page area below the browser chrome (where the mask applies).
  const contentRef = useRef<HTMLDivElement | null>(null);
  const regionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lens = useRef({ x: 0, y: 0, r: 0 });
  const tour = useRef<gsap.core.Timeline | null>(null);
  const resumeTimer = useRef<number | null>(null);
  const [fullView, setFullView] = useState(false);
  const [statusIdx, setStatusIdx] = useState(0);

  useEffect(() => {
    if (!loading) return;
    const id = window.setInterval(() => setStatusIdx((i) => (i + 1) % LOADING_STATUSES.length), 1200);
    return () => window.clearInterval(id);
  }, [loading]);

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

  // Self-guided tour: visits each finding (once when showing a live audit, looping for illustration).
  const startTour = () => {
    if (reducedMotion || loading) return;
    tour.current?.kill();
    const tl = gsap.timeline({ repeat: source === "live" ? 0 : -1, onUpdate: paint });
    tl.to(lens.current, { r: LENS_RADIUS * 0.85, duration: 0.45, ease: "power2.out" }, 0);
    activeRegions.forEach((_, i) => {
      const c = regionCentre(i);
      tl.to(lens.current, { x: c.x, y: c.y, duration: 0.9, ease: "power2.inOut" });
      tl.to({}, { duration: 1.0 });
    });
    // On a live result, get out of the way after one tour so the visitor can read it.
    if (source === "live") tl.to(lens.current, { r: 0, duration: 0.35, ease: "power2.in" });
    tour.current = tl;
  };

  useEffect(() => {
    const first = regionCentre(0);
    // Start hidden; the tour (or hovering, or "Show AI's view") reveals it.
    lens.current = { x: first.x, y: first.y, r: 0 };
    paint();
    const id = window.setTimeout(startTour, 300);
    return () => {
      window.clearTimeout(id);
      if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
      tour.current?.kill();
      gsap.killTweensOf(lens.current);
    };
  }, [reducedMotion, source, domainLabel, loading]);

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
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

  const onPointerLeave = () => {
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
        className="relative h-[340px] w-full touch-none cursor-crosshair select-none overflow-hidden rounded-[12px] border border-line bg-surface shadow-quiet-lg"
        aria-hidden
      >
        {/* Browser chrome */}
        <div className="flex h-[38px] items-center justify-between gap-2 border-b border-line bg-subtle px-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex shrink-0 gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
            </span>
            <span className="ml-1 truncate rounded-[6px] bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-2">
              {domainLabel}
            </span>
          </div>
          {typeof readinessScore === "number" && (
            <div className="flex shrink-0 items-baseline gap-0.5 font-mono leading-none">
              <span className="text-[22px] font-bold tabular-nums text-accent">
                {reducedMotion ? readinessScore : animatedScore}
              </span>
              <span className="text-[11px] text-ink-2">/100</span>
            </div>
          )}
        </div>

        <div ref={contentRef} className="absolute inset-x-0 bottom-0 top-[38px]">
          {/* What people see */}
          <div className={GRID} data-xray="page">
            {activeRegions.map((region, i) => (
              <div
                key={region.id}
                ref={(el) => {
                  regionRefs.current[i] = el;
                }}
                className="min-w-0 overflow-hidden"
                style={{ gridRow: region.rows }}
              >
                {region.human}
              </div>
            ))}
          </div>

          {/* What AI crawlers see, revealed through the lens */}
          <div
            data-xray="crawler"
            className={`absolute inset-0 ${GRID} bg-[#0A0C0A] font-mono`}
            style={{ WebkitMaskImage: crawlerMask, maskImage: crawlerMask }}
          >
            {activeRegions.map((region) => {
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
          {/* Loading scan-beam sweep */}
          {loading && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0A0C0A]/80 backdrop-blur-[1px]">
              <div className="h-0.5 w-3/4 animate-pulse rounded-full bg-accent shadow-[0_0_12px_var(--accent)]" />
              <span className="mt-3 text-[12px] text-accent">
                {LOADING_STATUSES[statusIdx]}
              </span>
            </div>
          )}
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
        {activeRegions.map((r) => (
          <li key={r.id}>{r.crawler.label}</li>
        ))}
      </ul>
    </figure>
  );
}
