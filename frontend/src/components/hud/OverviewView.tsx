"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileCode2,
  Globe,
  Layers,
  Network,
  Send,
  SlidersHorizontal,
} from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { PromptBrandGrid } from "@/components/hud/PromptBrandGrid";
import { ScoreBreakdown } from "@/components/hud/ScoreBreakdown";
import { QuickScanForm } from "@/components/hud/QuickScanForm";
import { ShareOfVoice } from "@/components/hud/ShareOfVoice";
import { EXAMPLE_SCAN_ID } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";

export function OverviewView() {
  const report = useAiseoStore((s) => s.report);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);
  if (!report) return null;

  const isSandbox = report.id === EXAMPLE_SCAN_ID;
  const prompts = report.visibility.prompt_results;
  const mentionedCount = prompts.filter((p) => p.brand_mentioned).length;
  const missedPrompts = prompts.filter((p) => !p.brand_mentioned);
  const criticalFindings = report.technical_audit.findings.filter(
    (f) => f.severity === "critical",
  );
  const warningFindings = report.technical_audit.findings.filter(
    (f) => f.severity === "warning",
  );
  const topBlocker = criticalFindings[0] ?? warningFindings[0] ?? null;

  const uniqueDomains = Array.from(
    new Set([
      ...report.visibility.top_citation_urls.map((c) => c.domain),
      ...prompts.flatMap((p) => p.cited_sources.map((c) => c.domain)),
    ]),
  ).slice(0, 4);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-5 sm:p-6">
      {/* Inline Quick Scan Header */}
      <section className="rounded-[12px] border border-line bg-surface p-5 shadow-quiet">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
                {isSandbox ? "Example report" : "Active Brand Audit"}
              </span>
              <Badge tone={isSandbox ? "neutral" : "accent"} mono>
                {report.brand_name}
              </Badge>
            </div>
            <h1 className="mt-2 font-display text-[26px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[32px]">
              {isSandbox
                ? "An example of a finished AISEO report"
                : `${report.brand_name} — AI Visibility & Readiness Overview`}
            </h1>
            <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-2">
              {isSandbox
                ? "Sample data for a fictional brand, so you can see every view. Run an audit below to get your own results."
                : `Audited ${report.url}. Review what AI search engines said below, fix technical blockers, and pitch cited publishers.`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setScanModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-canvas px-3 py-1.5 font-mono text-[11px] text-ink-2 transition-colors hover:text-ink"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Advanced Scan Options</span>
          </button>
        </div>

        <div className="mt-4">
          <QuickScanForm />
        </div>
      </section>

      {/* Plain-English 3-Part Diagnosis */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col justify-between rounded-[12px] border border-line bg-surface p-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
                1 · AI Visibility Verdict
              </span>
              <span className="font-mono text-lg font-semibold tabular-nums text-accent">
                {report.visibility.visibility_score}/100
              </span>
            </div>
            <h2 className="mt-2.5 text-[15px] font-semibold text-ink">
              Mentioned in {mentionedCount} of {prompts.length} buyer questions (
              {report.visibility.mention_rate_pct}%)
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">
              {missedPrompts.length > 0
                ? `Omitted when buyers ask: "${missedPrompts[0].prompt}". Competitors are capturing those recommendations instead.`
                : "Your brand appeared across all probed buyer questions."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveWorkspace("constellation")}
            className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline"
          >
            <Network className="h-3.5 w-3.5" />
            <span>Inspect AI Answers &amp; Citations</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-[12px] border border-line bg-surface p-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
                2 · Site Crawlability
              </span>
              <span className="font-mono text-lg font-semibold tabular-nums text-ink">
                {report.technical_audit.readiness_score}/100
              </span>
            </div>
            <div className="mt-2.5 flex items-center gap-1.5">
              {topBlocker ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
              )}
              <h2 className="text-[15px] font-semibold text-ink">
                {topBlocker ? topBlocker.title : "Technical site checks passed"}
              </h2>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">
              {topBlocker
                ? topBlocker.detail
                : "AI search crawlers can read your HTML, structured data, and /llms.txt cleanly."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveWorkspace("xray")}
            className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Review 5-Layer Site Audit</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-[12px] border border-line bg-surface p-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
                3 · Recommended Next Steps
              </span>
              <Badge tone="neutral" mono>
                ACTIONABLE
              </Badge>
            </div>
            <h2 className="mt-2.5 text-[15px] font-semibold text-ink">
              Ship on-site code fixes &amp; pitch {uniqueDomains.length} cited sites
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">
              {uniqueDomains.length > 0
                ? `AI engines heavily cite ${uniqueDomains.join(", ")}. Copy your generated /llms.txt + JSON-LD and pitch those sources.`
                : "Generate and deploy /llms.txt, JSON-LD schemas, and Answer-First Q&A sections."}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveWorkspace("fixes")}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              <span>Open action plan</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspace("outreach")}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-2 hover:text-ink hover:underline"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Open Outreach ({uniqueDomains.length})</span>
            </button>
          </div>
        </div>
      </section>

      {/* Score breakdown + competitive position */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <ScoreBreakdown report={report} />
        <ShareOfVoice report={report} />
      </div>

      <PromptBrandGrid report={report} />

      {/* Guided 4-Step Workflow */}
      <section className="rounded-[12px] border border-line bg-surface p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
            How AISEO Works — 4-Step Workflow
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[12px] text-ink-2">
            <Globe className="h-3.5 w-3.5 text-accent" />
            <span>{report.url}</span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "STEP 01",
              title: "Check AI Answers",
              desc: "See exact responses from Gemini, Perplexity & OpenAI and who they cite.",
              tab: "constellation" as const,
            },
            {
              step: "STEP 02",
              title: "Audit Technical Site",
              desc: "Verify robots.txt AI bots, SSR HTML, JSON-LD schema & /llms.txt.",
              tab: "xray" as const,
            },
            {
              step: "STEP 03",
              title: "Deploy Code Fixes",
              desc: "Copy ready-to-ship /llms.txt, JSON-LD blocks & Answer-First rewrites.",
              tab: "fixes" as const,
            },
            {
              step: "STEP 04",
              title: "Pitch Cited Sources",
              desc: "Track & contact the G2, Forbes, and Reddit URLs AI models trust.",
              tab: "outreach" as const,
            },
          ].map((item) => (
            <button
              key={item.step}
              type="button"
              onClick={() => setActiveWorkspace(item.tab)}
              className="group rounded-[10px] border border-line bg-canvas p-4 text-left transition-colors hover:border-accent"
            >
              <div className="font-mono text-[11px] font-semibold text-accent">{item.step}</div>
              <div className="mt-1 flex items-center justify-between text-[13px] font-semibold text-ink">
                <span>{item.title}</span>
                <ArrowRight className="h-3.5 w-3.5 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-2">{item.desc}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
