"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { ActionPlanSection } from "@/components/hud/ActionPlanSection";
import { CopyCodeBlock } from "@/components/hud/CopyCodeBlock";
import type { ScanReport } from "@/types/aiseo";

export function FixesStudio({ report }: { report: ScanReport }) {
  const { fixes, technical_audit: ta } = report;
  const [copiedBundle, setCopiedBundle] = useState(false);
  const currentHero =
    ta.render_check.meta_description ||
    ta.render_check.meta_title ||
    "Generic marketing copy without explicit pricing or buyer-question H2 structure.";

  const handleCopyBundle = async () => {
    const bundle = [
      fixes.json_ld_organization,
      fixes.json_ld_product_or_app,
      fixes.json_ld_faq,
    ].join("\n\n");
    await navigator.clipboard.writeText(bundle);
    setCopiedBundle(true);
    setTimeout(() => setCopiedBundle(false), 1400);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <header>
        <h1 className="font-display text-[26px] font-medium leading-tight tracking-[-0.02em] text-ink">
          Action plan — {report.brand_name}
        </h1>
        <p className="mt-1 text-[13px] text-ink-2">
          What to fix on your site, in order, with the exact code to ship.
        </p>
      </header>

      <ActionPlanSection report={report} />

      <div className="flex flex-wrap items-end justify-between gap-4 border-t border-line pt-6">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">All generated files</h2>
          <p className="text-[13px] text-ink-2">
            Every rewrite and code block from this scan in one place.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyBundle}
          className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-subtle"
        >
          {copiedBundle ? (
            <>
              <Check className="h-3.5 w-3.5 text-success" />
              <span>Copied All JSON-LD</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-ink-2" />
              <span>Copy All JSON-LD</span>
            </>
          )}
        </button>
      </div>

      <section className="space-y-3">
        <h3 className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted">
          Before / After Answer-First Diff
        </h3>
        <div className="space-y-3">
          {fixes.answer_first_rewrites.map((rw, idx) => (
            <div
              key={rw.suggested_h2}
              className="grid overflow-hidden rounded-[10px] border border-line bg-surface md:grid-cols-2"
            >
              <div className="border-b border-line p-4 md:border-b-0 md:border-r">
                <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-error">
                  <span>Current Gap #{idx + 1}</span>
                  <span>Low RAG Extractability</span>
                </div>
                <p className="text-xs leading-relaxed text-ink-2">
                  {idx === 0 ? `“${currentHero}” — ` : ""}
                  {rw.current_gap}
                </p>
              </div>
              <div className="bg-subtle/50 p-4">
                <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-success">
                  <span>Suggested H2: {rw.suggested_h2}</span>
                  <span>AI-Quotable</span>
                </div>
                <p className="text-xs leading-relaxed text-ink">{rw.suggested_answer}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <CopyCodeBlock
          title="/llms.txt Manifest"
          subtitle="Publish at your domain root for fast AI agent & crawler ingestion"
          code={fixes.llms_txt}
        />
        <CopyCodeBlock
          title="robots.txt AI Allow Block"
          subtitle="Explicitly permit OpenAI, Perplexity, Gemini, and Claude search crawlers"
          code={fixes.robots_txt_snippet}
        />
        <CopyCodeBlock
          title="JSON-LD: Organization"
          subtitle="Embed inside <head> to anchor brand identity & third-party sameAs links"
          code={fixes.json_ld_organization}
        />
        <CopyCodeBlock
          title="JSON-LD: SoftwareApplication / Product"
          subtitle="Provides unambiguous pricing & product metadata to prevent hallucinations"
          code={fixes.json_ld_product_or_app}
        />
      </section>

      <CopyCodeBlock
        title="JSON-LD: FAQPage"
        subtitle="Structured Q&A pairs matching your Answer-First H2 blocks"
        code={fixes.json_ld_faq}
      />
    </div>
  );
}
