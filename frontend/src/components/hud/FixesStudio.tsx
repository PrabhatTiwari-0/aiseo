"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import type { ScanReport } from "@/types/aiseo";

function CopyCodeBlock({
  title,
  subtitle,
  code,
}: {
  title: string;
  subtitle: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="overflow-hidden rounded-[10px] border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h3 className="text-xs font-semibold text-ink">{title}</h3>
          <p className="text-[11px] text-ink-2">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded-[6px] border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-subtle"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-success" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-ink-2" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="max-h-72 overflow-auto bg-canvas p-4 font-mono text-xs leading-relaxed text-ink">
        {code}
      </pre>
    </div>
  );
}

export function FixesStudio({ report }: { report: ScanReport }) {
  const { fixes, technical_audit: ta } = report;
  const [copiedBundle, setCopiedBundle] = useState(false);
  const currentHero =
    ta.render_check.meta_description ||
    ta.render_check.meta_title ||
    "Generic marketing copy without explicit pricing or buyer-question H2 structure.";

  const blockedBots = ta.crawler_statuses.filter((c) => c.status === "blocked").length;
  const checklist = [
    { label: "robots.txt", ok: blockedBots === 0, status: blockedBots ? `${blockedBots} blocked` : "Permitted" },
    { label: "/llms.txt", ok: ta.llms_txt.exists, status: ta.llms_txt.exists ? "Live" : "Missing" },
    { label: "JSON-LD", ok: ta.schema_check.found_types.length > 0, status: ta.schema_check.found_types.length ? `${ta.schema_check.found_types.length} types` : "Missing" },
    { label: "Q&A Copy", ok: ta.answer_first.question_heading_ratio >= 0.3, status: `${Math.round(ta.answer_first.question_heading_ratio * 100)}% Q-H2` },
  ];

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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-accent">
            Ready-to-Deploy GEO Artifacts
          </div>
          <h2 className="mt-1 text-lg font-semibold text-ink">
            Fix Studio — {report.brand_name}
          </h2>
          <p className="text-[13px] text-ink-2">
            Compare current extracted page copy against Answer-First rewrites, then deploy /llms.txt and JSON-LD blocks.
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

      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {checklist.map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between rounded-[8px] border border-line bg-surface px-3 py-2 text-xs"
          >
            <span className="font-mono text-[11px] text-ink-2">{item.label}</span>
            <span className={`font-mono text-[11px] font-medium ${item.ok ? "text-success" : "text-warning"}`}>
              {item.status}
            </span>
          </div>
        ))}
      </section>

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
