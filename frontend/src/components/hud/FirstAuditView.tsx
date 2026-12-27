"use client";

import { FileCode2, Globe, Network } from "lucide-react";
import Link from "next/link";

import { ScanWizard } from "@/components/hud/ScanWizard";
import { LensMascot } from "@/components/lens/LensMascot";

const WHAT_YOU_GET = [
  {
    icon: Globe,
    title: "Can AI read your site?",
    body: "Find out whether search tools can reach your page and understand what you offer.",
  },
  {
    icon: Network,
    title: "What AI tells buyers",
    body: "Connect an AI engine to test buyer questions. You can check the website without an API key.",
  },
  {
    icon: FileCode2,
    title: "What to fix first",
    body: "Start with three priorities. Open any task for instructions or save a brief for your team.",
  },
];

/** Full-page first-run onboarding when there are no scans yet. */
export function FirstAuditView() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-3 sm:p-10">
      <section className="rounded-[14px] border border-line bg-surface p-4 shadow-quiet sm:p-8">
        <div className="flex items-start gap-3 sm:gap-4">
          <LensMascot mood="hello" size={64} className="-ml-1 mt-0.5 hidden shrink-0 sm:block" />
          <div className="min-w-0">
            <h1 className="font-display text-[22px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[34px]">
              Run your first audit
            </h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-2">
              Confirm your website and brand, then choose “Skip & run now” for a page check. Use Next to add competitors and questions.
            </p>
          </div>
        </div>

        <div className="mt-6">
          <ScanWizard mode="inline" />
        </div>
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
        Want to explore a finished report first?{" "}
        <Link href="/workspace?scan=kova-sandbox" className="font-medium text-accent hover:underline">
          View example report
        </Link>
      </p>
    </div>
  );
}
