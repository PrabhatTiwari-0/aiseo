"use client";

import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Globe,
  Loader2,
  X,
  XCircle,
} from "lucide-react";
import gsap from "gsap";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { AnswerCard, ENGINE_LABELS } from "@/components/hud/AnswerCard";
import { buildXRayLayers } from "@/components/three/SiteXRayStack";
import { usePrefersReducedMotion } from "@/components/three/useScenePalette";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useCountUp } from "@/hooks/useCountUp";
import { useScan } from "@/hooks/useScan";
import { useAiseoStore, type ScanStep } from "@/store/useAiseoStore";
import type { AuditFinding, EngineName, PromptProbeResult, Severity } from "@/types/aiseo";

/** Plain-English names for the five audit layers, in buildXRayLayers order. */
const CHECK_LABELS: Record<AuditFinding["category"], string> = {
  crawlers: "AI bots allowed in",
  rendering: "Readable without JavaScript",
  schema: "Structured data (JSON-LD)",
  llms_txt: "/llms.txt guide for AI",
  content: "Answer-ready page content",
};
const CHECK_ORDER: AuditFinding["category"][] = [
  "crawlers",
  "rendering",
  "schema",
  "llms_txt",
  "content",
];

const STEPS: Array<{ id: ScanStep; label: string }> = [
  { id: "audit", label: "Read your site" },
  { id: "visibility", label: "Ask AI engines" },
  { id: "fixes", label: "Build fixes" },
  { id: "done", label: "Report ready" },
];

function useElapsedSeconds(startedAt: number | null, running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);
  return startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
}

function scoreTone(score: number) {
  if (score >= 70) return "text-success";
  if (score >= 40) return "text-warning";
  return "text-error";
}

function SeverityIcon({ severity }: { severity: Severity }) {
  if (severity === "pass") return <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />;
  if (severity === "warning") return <AlertTriangle className="h-4 w-4 text-warning" aria-hidden />;
  return <XCircle className="h-4 w-4 text-error" aria-hidden />;
}

function StepTracker({ current, failed }: { current: ScanStep | null; failed: boolean }) {
  const currentIdx = STEPS.findIndex((s) => s.id === current);
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-2" aria-label="Scan progress">
      {STEPS.map((step, idx) => {
        const done = idx < currentIdx || current === "done";
        const active = idx === currentIdx && current !== "done";
        return (
          <li key={step.id} className="flex items-center gap-2">
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-semibold ${
                done
                  ? "border-success bg-success text-accent-fg"
                  : active
                    ? failed
                      ? "border-error text-error"
                      : "border-accent text-accent"
                    : "border-line text-muted"
              }`}
            >
              {done ? (
                <Check className="h-3 w-3" aria-hidden />
              ) : active && !failed ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              ) : (
                idx + 1
              )}
            </span>
            <span
              className={`text-[13px] ${
                done || active ? "font-medium text-ink" : "text-muted"
              }`}
              aria-current={active ? "step" : undefined}
            >
              {step.label}
            </span>
            {idx < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-line" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

type CheckLevel = "full" | "partial" | "low";
const checkLevel = (earned: number, max: number): CheckLevel =>
  earned >= max ? "full" : earned / max >= 0.5 ? "partial" : "low";
const LEVEL_SEVERITY: Record<CheckLevel, Severity> = { full: "pass", partial: "warning", low: "critical" };
const LEVEL_TEXT: Record<CheckLevel, string> = { full: "text-success", partial: "text-warning", low: "text-error" };

/**
 * Site checks land one at a time (GSAP), each adding its points to a readiness total
 * that visibly builds from its parts. Instant under reduced motion.
 */
function SiteChecksPanel() {
  const liveAudit = useAiseoStore((s) => s.liveAudit);
  const isScanning = useAiseoStore((s) => s.isScanning);
  const reducedMotion = usePrefersReducedMotion();
  const layers = useMemo(() => (liveAudit ? buildXRayLayers(liveAudit) : null), [liveAudit]);
  const components = useMemo(
    () => new Map((liveAudit?.score_breakdown ?? []).map((c) => [c.category, c])),
    [liveAudit],
  );
  const rowRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [landed, setLanded] = useState(0);
  const [total, setTotal] = useState<number | null>(null);

  useLayoutEffect(() => {
    if (!liveAudit) {
      setLanded(0);
      setTotal(null);
      return;
    }
    if (reducedMotion) {
      setLanded(CHECK_ORDER.length);
      setTotal(liveAudit.readiness_score);
      return;
    }
    setLanded(0);
    setTotal(0);
    const counter = { value: 0 };
    let running = 0;
    const tl = gsap.timeline();
    CHECK_ORDER.forEach((category, i) => {
      running += components.get(category)?.earned ?? 0;
      const target = running;
      tl.call(() => setLanded(i + 1));
      const el = rowRefs.current[i];
      // immediateRender: false keeps each placeholder visible until its own turn.
      if (el) {
        tl.fromTo(el, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.28, ease: "power2.out", immediateRender: false });
      }
      tl.to(
        counter,
        { value: target, duration: 0.35, ease: "power1.out", onUpdate: () => setTotal(Math.round(counter.value)) },
        "<0.08",
      );
    });
    // Land exactly on the audited score (components always sum to it; this guards old data).
    tl.call(() => setTotal(liveAudit.readiness_score));
    return () => {
      tl.kill();
    };
  }, [liveAudit, reducedMotion, components]);

  const done = liveAudit !== null && landed >= CHECK_ORDER.length;

  return (
    <section className="rounded-[12px] border border-line bg-surface p-4" aria-labelledby="checks-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="checks-heading" className="text-[14px] font-semibold text-ink">
          Can AI read your site?
        </h2>
        <div className="text-right" aria-live="polite">
          <span
            className={`font-mono text-[22px] font-semibold tabular-nums ${
              liveAudit && done ? scoreTone(liveAudit.readiness_score) : liveAudit ? "text-ink" : "text-muted"
            }`}
          >
            {total ?? "--"}
          </span>
          <span className="font-mono text-[12px] text-muted">/100</span>
        </div>
      </div>
      <p className="mt-0.5 text-[12px] text-ink-2">
        {liveAudit
          ? "Technical readiness: each check adds the points it earned."
          : "Fetching robots.txt, raw HTML, structured data and /llms.txt…"}
      </p>

      <ul className="mt-3 space-y-1.5">
        {CHECK_ORDER.map((category, idx) => {
          const layer = idx < landed ? layers?.find((l) => l.category === category) : undefined;
          const comp = components.get(category);
          const level = comp ? checkLevel(comp.earned, comp.max_points) : null;
          return (
            <li
              key={category}
              ref={(el) => {
                rowRefs.current[idx] = el;
              }}
              className={`flex items-start gap-2.5 rounded-[8px] border px-3 py-2 ${
                layer ? "border-line bg-canvas" : "border-dashed border-line"
              }`}
            >
              <span className="mt-0.5 shrink-0">
                {layer ? (
                  <SeverityIcon severity={level ? LEVEL_SEVERITY[level] : layer.severity} />
                ) : (
                  <span className="block h-4 w-4 animate-pulse rounded-full bg-subtle" aria-hidden />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className={`text-[13px] font-medium ${layer ? "text-ink" : "text-muted"}`}>
                  {CHECK_LABELS[category]}
                </div>
                {layer && <div className="truncate text-[12px] text-ink-2">{layer.subtitle}</div>}
              </div>
              {layer && comp && level && (
                <span className={`shrink-0 font-mono text-[12px] tabular-nums ${LEVEL_TEXT[level]}`}>
                  +{comp.earned}
                  <span className="text-muted">/{comp.max_points}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>

      {liveAudit?.render_check.fetch_error && (
        <div className="mt-3 rounded-[8px] border border-warning/30 bg-warning/10 p-2.5 text-[12px] text-ink">
          We couldn&apos;t fully fetch the site ({liveAudit.render_check.fetch_error}). AI answers
          are still being checked.
        </div>
      )}
      {!liveAudit && isScanning && (
        <span className="sr-only" role="status">
          Running site checks
        </span>
      )}
    </section>
  );
}

/** Slides an element in once when it mounts (e.g. an answer replacing its placeholder). */
function EnterOnMount({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  useLayoutEffect(() => {
    if (reducedMotion || !ref.current) return;
    const tween = gsap.fromTo(
      ref.current,
      { opacity: 0, y: 12, scale: 0.985 },
      { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: "power3.out", clearProps: "transform,opacity" },
    );
    return () => {
      tween.kill();
    };
  }, [reducedMotion]);
  return <div ref={ref}>{children}</div>;
}

function PendingAnswerCard({
  prompt,
  engine,
  simulated,
}: {
  prompt: string | null;
  engine: string | null;
  simulated: boolean;
}) {
  const label = engine && engine in ENGINE_LABELS
    ? ENGINE_LABELS[engine as keyof typeof ENGINE_LABELS]
    : "AI engine";
  return (
    <div className="rounded-[12px] border border-dashed border-line bg-surface/60 px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] text-muted">
          {simulated ? `Simulated ${label} answer to a buyer question` : `A buyer asks ${label}`}
        </div>
        {simulated && <Badge tone="warning">Simulated</Badge>}
      </div>
      {prompt ? (
        <div className="text-[14px] font-semibold leading-snug text-ink">{prompt}</div>
      ) : (
        <div className="mt-1 h-4 w-2/3 animate-pulse rounded bg-subtle" />
      )}
      <div className="mt-2.5 flex items-center gap-2 text-[12px] text-ink-2">
        <span className="flex gap-1" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent"
              style={{ animationDelay: `${i * 180}ms` }}
            />
          ))}
        </span>
        {simulated ? "Generating simulated answer…" : "Waiting for the answer…"}
      </div>
    </div>
  );
}

function AnswersFeed() {
  const scanTarget = useAiseoStore((s) => s.scanTarget);
  const scanStep = useAiseoStore((s) => s.scanStep);
  const planned = useAiseoStore((s) => s.plannedProbes);
  const liveProbes = useAiseoStore((s) => s.liveProbes);
  const total = useAiseoStore((s) => s.scanTotalPrompts);

  const received = Object.values(liveProbes);
  const mentioned = received.filter((p) => p.brand_mentioned).length;
  const slotCount = Math.max(total, planned.length, received.length);
  const slots = Array.from({ length: slotCount }, (_, index) => ({
    index,
    plan: planned.find((p) => p.index === index) ?? null,
    probe: liveProbes[index] as PromptProbeResult | undefined,
  }));

  if (!scanTarget) return null;

  return (
    <section aria-labelledby="answers-heading" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="answers-heading" className="text-[14px] font-semibold text-ink">
            What AI tells buyers
          </h2>
          <p className="text-[12px] text-ink-2">
            Each card is a buyer-style question and the answer the engine gave.
          </p>
        </div>
        {received.length > 0 && (
          <div className="text-right" role="status" aria-live="polite">
            <div className="text-[13px] text-ink">
              <strong className={mentioned ? "text-success" : "text-error"}>
                {scanTarget.brandName}
              </strong>{" "}
              mentioned in{" "}
              <strong className="tabular-nums">
                {mentioned} of {received.length}
              </strong>{" "}
              answers{scanStep === "visibility" ? " so far" : ""}
            </div>
            {slotCount > 0 && (
              <div className="mt-1 h-1 w-40 overflow-hidden rounded-full bg-subtle sm:ml-auto">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-500"
                  style={{ width: `${(received.length / slotCount) * 100}%` }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {slotCount === 0 ? (
        <div className="rounded-[12px] border border-dashed border-line p-6 text-center text-[13px] text-ink-2">
          Buyer questions will be sent to AI engines as soon as the site check finishes.
        </div>
      ) : (
        <div className="space-y-3">
          {slots.map(({ index, plan, probe }) =>
            probe ? (
              <EnterOnMount key={`done-${index}`}>
                <AnswerCard probe={probe} brandName={scanTarget.brandName} extraCompetitors={scanTarget.competitors} />
              </EnterOnMount>
            ) : (
              <PendingAnswerCard
                key={`pending-${index}`}
                prompt={plan?.prompt ?? null}
                engine={plan?.engine ?? null}
                simulated={Boolean(plan?.simulated)}
              />
            ),
          )}
        </div>
      )}
    </section>
  );
}

function ResultBanner() {
  const result = useAiseoStore((s) => s.scanResult);
  const closeLiveScan = useAiseoStore((s) => s.closeLiveScan);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setRenderDimension = useAiseoStore((s) => s.setRenderDimension);
  const overall = useCountUp(result ? result.overall_score : null, 1200);

  if (!result) return null;
  const prompts = result.visibility.prompt_results;
  const mentioned = prompts.filter((p) => p.brand_mentioned).length;
  const critical = result.technical_audit.findings.filter((f) => f.severity === "critical").length;

  const openAnswers = () => {
    closeLiveScan();
    setRenderDimension("2d");
    setActiveWorkspace("constellation");
  };

  return (
    <section
      className="animate-rise rounded-[14px] border border-accent/30 bg-surface p-5 shadow-quiet-lg"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center gap-5">
        <div className="flex items-baseline gap-1">
          <span className={`text-[52px] font-semibold leading-none tracking-[-0.03em] ${scoreTone(result.overall_score)}`}>
            {overall}
          </span>
          <span className="text-[15px] text-muted">/100</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted">
            Overall AI search score
          </div>
          <p className="mt-0.5 text-[15px] font-semibold leading-snug text-ink">
            {mentioned === 0
              ? `AI engines didn't recommend ${result.brand_name} in any of ${prompts.length} buyer questions.`
              : `${result.brand_name} came up in ${mentioned} of ${prompts.length} buyer questions.`}{" "}
            {critical > 0
              ? `${critical} critical site issue${critical === 1 ? "" : "s"} to fix.`
              : "No critical site issues found."}
          </p>
          <p className="mt-0.5 text-[12px] text-ink-2">
            Visibility {result.visibility.visibility_score}/100 (55% of score) · Site readiness{" "}
            {result.technical_audit.readiness_score}/100 (45%)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={openAnswers}>
            Review all answers
          </Button>
          <Button onClick={closeLiveScan}>
            Open full report
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </section>
  );
}

function SimulatedBanner() {
  const scanTarget = useAiseoStore((s) => s.scanTarget);
  const isScanning = useAiseoStore((s) => s.isScanning);
  const scanEngines = useAiseoStore((s) => s.scanEngines);
  const announced = useAiseoStore((s) => s.simulatedEngines);
  const liveProbes = useAiseoStore((s) => s.liveProbes);

  // Prefer the server's up-front announcement; fall back to what answers report.
  const simulated: EngineName[] =
    announced ??
    Array.from(
      new Set(
        Object.values(liveProbes)
          .filter((p) => p.mode === "demo")
          .map((p) => p.engine),
      ),
    );
  if (!scanTarget || simulated.length === 0) return null;

  const names = (list: EngineName[]) => list.map((e) => ENGINE_LABELS[e]).join(", ");
  const live = (scanEngines ?? []).filter((e) => !simulated.includes(e));
  const verb = isScanning ? "will be" : "are";
  const envVars = simulated
    .map((e) => (e === "demo" ? null : `${e.toUpperCase()}_API_KEY`))
    .filter(Boolean)
    .join(", ");

  return (
    <div
      className="flex gap-2.5 rounded-[10px] border border-warning/40 bg-warning/10 p-3.5 text-[13px] text-ink"
      role="note"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
      <div className="space-y-1">
        {live.length === 0 ? (
          <p>
            <strong>These AI answers {verb} simulated.</strong> No API key is configured for{" "}
            {names(simulated)}, so a demo engine answers instead. The answers don&apos;t reflect
            what real AI search says about {scanTarget.brandName}. The site checks are real.
          </p>
        ) : (
          <p>
            <strong>
              {names(simulated)} answers {verb} simulated
            </strong>{" "}
            because no API key is configured for {simulated.length === 1 ? "it" : "them"}.
            Answers from {names(live)} are real.
          </p>
        )}
        {envVars && (
          <p className="text-[12px] text-ink-2">
            For real answers, add <code className="font-mono">{envVars}</code> to the backend{" "}
            <code className="font-mono">.env</code>, or paste a key under Advanced Scan Options.
          </p>
        )}
      </div>
    </div>
  );
}

export function LiveScanView() {
  const scanTarget = useAiseoStore((s) => s.scanTarget);
  const scanStep = useAiseoStore((s) => s.scanStep);
  const statusText = useAiseoStore((s) => s.scanStatusText);
  const isScanning = useAiseoStore((s) => s.isScanning);
  const scanError = useAiseoStore((s) => s.scanError);
  const startedAt = useAiseoStore((s) => s.scanStartedAt);
  const closeLiveScan = useAiseoStore((s) => s.closeLiveScan);
  const { cancelScan } = useScan();
  const elapsed = useElapsedSeconds(startedAt, isScanning);

  if (!scanTarget) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-5 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[12px] text-ink-2">
            <Globe className="h-3.5 w-3.5 text-accent" aria-hidden />
            <span className="truncate font-mono">{scanTarget.url}</span>
            {isScanning && (
              <span className="font-mono tabular-nums text-muted">· {elapsed}s</span>
            )}
          </div>
          <h1 className="mt-1 font-display text-[26px] font-medium leading-tight tracking-[-0.02em] text-ink sm:text-[30px]">
            {scanStep === "done"
              ? `${scanTarget.brandName}: scan complete`
              : `Checking how AI sees ${scanTarget.brandName}`}
          </h1>
          {isScanning && statusText && (
            <p className="mt-1 text-[13px] text-ink-2" role="status" aria-live="polite">
              {statusText}
            </p>
          )}
        </div>
        {isScanning ? (
          <Button variant="secondary" onClick={cancelScan}>
            <X className="h-3.5 w-3.5" />
            Cancel scan
          </Button>
        ) : scanError ? (
          <Button variant="secondary" onClick={closeLiveScan}>
            Back to workspace
          </Button>
        ) : null}
      </header>

      <StepTracker current={scanStep} failed={Boolean(scanError)} />

      {scanError && (
        <div className="rounded-[10px] border border-error/30 bg-error/10 p-4 text-[13px] text-error" role="alert">
          <strong>Scan failed:</strong> {scanError}
        </div>
      )}

      <SimulatedBanner />

      <ResultBanner />

      <div className="grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-5">
          <SiteChecksPanel />
        </div>
        <AnswersFeed />
      </div>
    </div>
  );
}
