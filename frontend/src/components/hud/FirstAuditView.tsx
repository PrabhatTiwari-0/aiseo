"use client";

import { FileCode2, Globe, Network, SlidersHorizontal } from "lucide-react";
import Link from "next/link";

import { QuickScanForm } from "@/components/hud/QuickScanForm";
import { useAiseoStore } from "@/store/useAiseoStore";

const WHAT_YOU_GET = [
  {
    icon: Globe,
    title: "Can AI read your site?",
    body: "A 0–100 readiness score: crawler access, server-rendered content, structured data, /llms.txt and answer-ready copy.",
  },
  {
    icon: Network,
    title: "What AI tells buyers",
    body: "The answers Gemini, Perplexity and ChatGPT give to buyer questions: who they recommend, at what rank, and which sites they quote.",
  },
  {
    icon: FileCode2,
    title: "What to fix first",
    body: "An action plan ordered by impact, with the exact code to ship and a Verify button that re-checks your live site.",
  },
];

/** Shown when there are no scans yet: start an audit (no demo data by default). */
export function FirstAuditView() {
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-5 sm:p-10">
      <section className="rounded-[14px] border border-line bg-surface p-6 shadow-quiet sm:p-8">
        <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[34px]">
          Run your first audit
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-2">
          Enter your website and brand. AISEO checks how AI crawlers read your site, asks AI engines the
          questions your buyers ask, and turns the gaps into an action plan.
        </p>

        <div className="mt-5">
          <QuickScanForm autoFocus />
        </div>

        <button
          type="button"
          onClick={() => setScanModalOpen(true)}
          className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-2 hover:text-ink"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
          Advanced options: engines, your own questions, API keys
        </button>
      </section>

      <section aria-labelledby="what-you-get" className="grid gap-3 sm:grid-cols-3">
        <h2 id="what-you-get" className="sr-only">
          What an audit gives you
        </h2>
        {WHAT_YOU_GET.map(({ icon: Icon, title, body }) => (
          <div key={title} className="rounded-[12px] border border-line bg-surface p-4">
            <Icon className="h-4 w-4 text-accent" aria-hidden />
            <h3 className="mt-2 text-[14px] font-semibold text-ink">{title}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{body}</p>
          </div>
        ))}
      </section>

      <p className="text-center text-[13px] text-ink-2">
        Want to see a finished report first?{" "}
        <Link href="/workspace?scan=kova-sandbox" className="font-medium text-accent hover:underline">
          View an example report
        </Link>
      </p>
    </div>
  );
}
