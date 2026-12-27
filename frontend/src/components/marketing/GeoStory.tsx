"use client";

import { Check, Sparkles, UserRound, X } from "lucide-react";
import type { ReactNode } from "react";
import { useReadingStep } from "./useReadingStep";

const QUESTION = "What's the best invoicing tool for freelancers under $15/mo?";

const STEPS = [
  {
    kicker: "01 · Buyer asks AI",
    title: "A buyer asks for a recommendation.",
    body: `They ask one specific question: “${QUESTION}”`,
  },
  {
    kicker: "02 · Shortlist",
    title: "Three names. Yours isn't there.",
    body: "An answer can leave out a product that fits the buyer’s budget.",
  },
  {
    kicker: "03 · Site audit",
    title: "Can a crawler see your price?",
    body: "A crawler may miss pricing if your site blocks access or loads it only after a click.",
  },
  {
    kicker: "04 · Action plan",
    title: "Start with the biggest barrier.",
    body: "Check access rules, then publish key details as readable text.",
  },
  {
    kicker: "05 · Recheck",
    title: "Ask the same question again.",
    body: "Compare answers from a connected engine. A mention is possible, never guaranteed.",
  },
];

// ---------------------------------------------------------------------------------------
// Illustrative search results and report excerpts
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
    <FrameShell title="Example AI answer">
      <div className="flex justify-end">
        <div className="flex max-w-[85%] items-start gap-2">
          <p className="rounded-[12px] rounded-tr-[4px] bg-accent px-3 py-2 text-[13px] leading-snug text-accent-fg">
            <span>{QUESTION}</span>
          </p>
          <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line bg-canvas">
            <UserRound className="h-3.5 w-3.5 text-muted" aria-hidden />
          </span>
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-[12px] text-muted">
        Buyer criteria · Invoicing, freelance use, under $15 per month
      </div>
    </FrameShell>
  );
}

function SceneShortlist() {
  return (
    <FrameShell title="Example AI answer">
      <p className="text-[13px] text-ink-2">
        For freelancers on a budget, the top options are:
      </p>
      <RankRow rank={1} name="Invoice Oak" />
      <RankRow rank={2} name="Booklane" />
      <RankRow rank={3} name="Paynote" />
      <div

        className="flex items-center gap-2 rounded-[8px] border border-dashed border-error/50 px-3 py-2 text-[13px] font-medium text-error-ink"
      >
        <X className="h-3.5 w-3.5" aria-hidden /> Ledgerly: not mentioned
      </div>
    </FrameShell>
  );
}

function SceneBlind() {
  const findings = [
    "OAI-SearchBot blocked by robots.txt",
    "Pricing only appears after JavaScript runs",
    "No FAQ structured data to quote",
  ];
  return (
    <FrameShell title="What the AI could see on ledgerly.example">
      {findings.map((f) => (
        <div key={f} className="flex items-center gap-2 text-[13px] text-ink">
          <span className="flex h-5 w-5 items-center justify-center rounded-full border-[1.5px] border-error text-error">
            <X className="h-3 w-3" aria-hidden />
          </span>
          {f}
        </div>
      ))}
      <div className="pt-2">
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
        <div key={label} className="flex items-center gap-2.5 rounded-[8px] border border-line bg-canvas px-3 py-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-success text-accent-fg">
            <Check className="h-3 w-3" aria-hidden />
          </span>
          <span className="text-[13px] text-ink">{label}</span>
          <span className="ml-auto font-mono text-[12px] text-success-ink">{pts}</span>
        </div>
      ))}
      <div className="rounded-[8px] border border-line px-3 py-2.5">
        <div className="flex items-baseline justify-between text-[12px] text-ink-2">
          <span>Site readiness</span>
          <span className="text-[20px] font-semibold text-ink">
            <span>84</span>
            <span className="text-[12px] font-normal text-muted">/100</span>
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-success/15">
          <div className="h-full w-[84%] rounded-full bg-success" />
        </div>
      </div>
    </FrameShell>
  );
}

function SceneShortlisted() {
  return (
    <FrameShell title="Example AI answer">
      <p className="text-[13px] text-ink-2">
        For freelancers on a budget, the top options are:
      </p>
      <RankRow rank={1} name="Ledgerly" you />
      <RankRow rank={2} name="Invoice Oak" />
      <RankRow rank={3} name="Booklane" />
      <div className="flex items-center gap-1.5 text-[12px] text-success-ink">
        <Check className="h-3.5 w-3.5" aria-hidden /> Pricing quoted correctly from ledgerly.example
      </div>
    </FrameShell>
  );
}

const SCENES = [SceneAsk, SceneShortlist, SceneBlind, SceneFix, SceneShortlisted];

// ---------------------------------------------------------------------------------------

export function GeoStory() {
  const { list, active } = useReadingStep();
  const Current = SCENES[active];
  return (
    <div className="mt-12 grid gap-x-10 lg:grid-cols-12">
      <ol ref={list} className="lg:col-span-5">
        {STEPS.map((step, i) => {
          const Scene = SCENES[i];
          return (
            <li key={step.kicker} data-current={active === i} className="reading-step border-t border-line py-7">
              <span className="font-mono text-xs uppercase tracking-wider text-success-ink">{step.kicker}</span>
              <h2 className="mt-3 text-2xl font-medium tracking-tight">{step.title}</h2>
              <p className="mt-2 text-[15px] text-ink-2">{step.body}</p>
              <div className="reading-inline mt-5"><Scene /></div>
            </li>
          );
        })}
      </ol>
      <div className="reading-stage lg:col-span-7" aria-hidden="true">
        <div key={active} className="reading-frame"><Current /></div>
        <p className="mt-3 font-mono text-xs text-muted">Illustrative example · {active + 1} / {STEPS.length}</p>
      </div>
    </div>
  );
}
