"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { ActionPlanSection } from "@/components/hud/ActionPlanSection";
import { CopyCodeBlock, NotesList } from "@/components/hud/CopyCodeBlock";
import type { ScanReport } from "@/types/aiseo";

export function FixesStudio({ report }: { report: ScanReport }) {
  const { fixes, technical_audit: ta } = report;
  const [copiedBundle, setCopiedBundle] = useState(false);
  const notes = fixes.notes ?? {};
  const codeBlocks = [
    { key: "llms_txt", title: "/llms.txt", subtitle: "Save at your domain root, served as plain text" },
    { key: "robots_txt_snippet", title: "robots.txt allow block", subtitle: "Lets every AI crawler this audit checks reach your pages" },
    { key: "json_ld_organization", title: "JSON-LD: Organization", subtitle: "Paste inside <head> on your homepage" },
    { key: "json_ld_product_or_app", title: "JSON-LD: Product / SoftwareApplication", subtitle: "Paste inside <head>; price comes from your page" },
    { key: "json_ld_faq", title: "JSON-LD: FAQPage", subtitle: "Questions answered on your page, plus suggestions" },
  ] as const;

  const handleCopyBundle = async () => {
    const bundle = [fixes.json_ld_organization, fixes.json_ld_product_or_app, fixes.json_ld_faq]
      .filter((block) => block.trim())
      .join("\n\n");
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
        <h3 className="text-[13px] font-semibold text-ink">Suggested question headings</h3>
        {fixes.answer_first_rewrites.length === 0 && !notes.answer_first_rewrites?.length && (
          <p className="text-[13px] text-ink-2">Your page already covers the questions we check for.</p>
        )}
        {fixes.answer_first_rewrites.map((rw) => (
          <div
            key={rw.suggested_h2}
            className="grid overflow-hidden rounded-[10px] border border-line bg-surface md:grid-cols-2"
          >
            <div className="border-b border-line p-4 md:border-b-0 md:border-r">
              <div className="mb-1 text-[12px] font-medium text-ink-2">What we found</div>
              <p className="text-[13px] leading-relaxed text-ink-2">{rw.current_gap}</p>
            </div>
            <div className="bg-subtle/50 p-4">
              <div className="mb-1 text-[12px] font-medium text-ink-2">Add this heading and answer</div>
              <div className="text-[13px] font-semibold text-ink">{rw.suggested_h2}</div>
              <p className="mt-1 text-[13px] leading-relaxed text-ink">{rw.suggested_answer}</p>
            </div>
          </div>
        ))}
        {notes.answer_first_rewrites?.length ? (
          <div className="overflow-hidden rounded-[10px] border border-line">
            <NotesList notes={notes.answer_first_rewrites} />
          </div>
        ) : null}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        {codeBlocks.map(({ key, title, subtitle }) =>
          fixes[key].trim() ? (
            <CopyCodeBlock key={key} title={title} subtitle={subtitle} code={fixes[key]} notes={notes[key]} />
          ) : notes[key]?.length ? (
            <div key={key} className="overflow-hidden rounded-[10px] border border-line bg-surface">
              <div className="border-b border-line px-4 py-3">
                <h3 className="text-xs font-semibold text-ink">{title}</h3>
                <p className="text-[11px] text-ink-2">Not generated for this page</p>
              </div>
              <NotesList notes={notes[key]} />
            </div>
          ) : null,
        )}
      </section>
    </div>
  );
}
