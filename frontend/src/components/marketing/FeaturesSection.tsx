"use client";

import { Check, FileCode2, Globe, LineChart } from "lucide-react";
import { useState } from "react";

import { Container } from "@/components/layout/Container";
import { Badge } from "@/components/ui/Badge";

const XRAY_LAYERS = [
  // Same weights as the readiness score (app/services/scoring.py): 20 + 25 + 20 + 5 + 30 = 100.
  { id: "crawlers", code: "01", name: "AI bots allowed", weight: 20 },
  { id: "rendering", code: "02", name: "Readable without JavaScript", weight: 25 },
  { id: "schema", code: "03", name: "Structured data", weight: 20 },
  { id: "llms", code: "04", name: "/llms.txt guide", weight: 5 },
  { id: "content", code: "05", name: "Answer-ready content", weight: 30 },
];

const ANSWER_CHIPS = ["Rank per engine", "Share of voice", "Cited URLs"];

const SPARK_POINTS = [18, 24, 29, 41, 56, 68];
const SPARK_DOMAINS = ["g2.com", "reddit.com", "capterra.com"];

export function FeaturesSection() {
  const [fixedLayers, setFixedLayers] = useState<string[]>(["rendering", "content"]);
  const [actionView, setActionView] = useState<"code" | "ai">("code");
  const [verified, setVerified] = useState(false);

  const readinessScore = XRAY_LAYERS.reduce(
    (sum, layer) => (fixedLayers.includes(layer.id) ? sum + layer.weight : sum),
    0,
  );

  const toggleLayer = (id: string) => {
    setFixedLayers((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const sparkPath = SPARK_POINTS.map((v, i) => {
    const x = 8 + (i / (SPARK_POINTS.length - 1)) * 184;
    const y = 52 - (v / 100) * 44;
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  return (
    <section id="capabilities" className="border-t border-line py-12 sm:py-16">
      <Container className="space-y-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-[30px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[38px]">
            Explore a sample report
          </h2>
        </div>

        {/* 1. Example citation evidence */}
        <div className="grid gap-6 rounded-[14px] border border-line bg-surface p-6 sm:p-7 lg:grid-cols-12 lg:items-center">
          <div className="space-y-3 lg:col-span-5">
            <Badge tone="neutral">01 · Answers</Badge>
            <h3 className="text-[22px] font-medium leading-tight text-ink">
              Check what an answer cites.
            </h3>
            <p className="text-[14px] leading-relaxed text-ink-2">
              Compare the answer with its source. Does the price match what you publish?
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {ANSWER_CHIPS.map((chip) => (
                <span
                  key={chip}
                  className="rounded-[6px] border border-line bg-canvas px-2.5 py-1 text-[11px] text-ink-2"
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>
          <div className="lg:col-span-7">
            <div className="rounded-lg border border-line bg-canvas p-5">
              <p className="font-mono text-xs uppercase tracking-wider text-success-ink">Illustrative answer</p>
              <p className="my-4 text-lg">“Kova Starter costs $29 per month for small teams.”</p>
              <details className="border-t border-line pt-3 text-sm">
                <summary className="cursor-pointer py-2 font-medium text-ink">Inspect the cited source</summary>
                <p className="mt-3 font-mono text-xs text-ink-2">kovacrm.com/pricing</p>
                <p className="mt-2 text-ink-2">The pricing page lists the same plan and monthly price. Compare each claim against the page the assistant cites.</p>
              </details>
            </div>
          </div>
        </div>

        {/* 2. Interactive 3-Card Bento Strip */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Card 1: Interactive 5-layer X-ray checklist */}
          <div className="rounded-[14px] border border-line bg-surface p-6">
            <div className="flex items-center justify-between">
              <Badge tone="neutral">02 · Find what blocks AI</Badge>
              <span className="font-mono text-[13px] font-semibold tabular-nums text-accent">
                {readinessScore}/100
              </span>
            </div>
            <p className="mt-2.5 text-[13px] text-ink-2">Toggle a layer to move the score.</p>
            <div className="mt-3 space-y-1.5">
              {XRAY_LAYERS.map((layer) => {
                const on = fixedLayers.includes(layer.id);
                return (
                  <button
                    key={layer.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleLayer(layer.id)}
                    className={`flex w-full items-center justify-between rounded-[6px] border px-3 py-1.5 text-left text-[12px] transition-colors ${
                      on
                        ? "border-accent/40 bg-accent/10 text-ink"
                        : "border-line bg-canvas text-ink-2 hover:text-ink"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className={`text-[11px] ${on ? "text-success" : "text-error"}`}>
                        {on ? "✓" : "✕"}
                      </span>
                      <span className="font-medium">{layer.name}</span>
                    </span>
                    <span className="font-mono text-[11px] text-ink-2">+{layer.weight}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 2: Action Plan Code <-> AI view toggle */}
          <div className="flex flex-col justify-between rounded-[14px] border border-line bg-surface p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <Badge tone="neutral">03 · Action plan</Badge>
                <div className="inline-flex rounded-[6px] border border-line bg-canvas p-0.5 text-[11px]">
                  {(["code", "ai"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      aria-pressed={actionView === tab}
                      onClick={() => setActionView(tab)}
                      className={`rounded-[4px] px-2 py-0.5 transition-colors ${
                        actionView === tab ? "bg-surface font-medium text-ink shadow-quiet" : "text-ink-2"
                      }`}
                    >
                      {tab === "code" ? "Code" : "What AI reads"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-2.5 text-[13px] text-ink-2">
                Ship JSON-LD and verify live.
              </p>

              {actionView === "code" ? (
                <pre className="mt-3 overflow-x-auto rounded-[8px] border border-line bg-canvas p-3 font-mono text-[11px] leading-relaxed text-ink">
{`{
  "@type": "SoftwareApplication",
  "name": "Kova",
  "offers": { "price": "29" }
}`}
                </pre>
              ) : (
                <div className="mt-3 flex flex-wrap gap-1.5 rounded-[8px] border border-line bg-canvas p-3">
                  <span className="rounded-[6px] border border-line bg-surface px-2 py-1 font-mono text-[11px] text-ink">
                    name: Kova
                  </span>
                  <span className="rounded-[6px] border border-line bg-surface px-2 py-1 font-mono text-[11px] text-accent">
                    price: 29
                  </span>
                  <span className="rounded-[6px] border border-line bg-surface px-2 py-1 font-mono text-[11px] text-ink">
                    type: SoftwareApplication
                  </span>
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between">
              <FileCode2 className="h-4 w-4 text-muted" aria-hidden />
              <button
                type="button"
                aria-pressed={verified}
                onClick={() => setVerified((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 text-[11px] font-medium transition-colors ${
                  verified
                    ? "border-success/40 bg-success/10 text-success"
                    : "border-line bg-canvas text-ink hover:border-accent/40"
                }`}
              >
                {verified ? <Check className="h-3.5 w-3.5" /> : null}
                <span>{verified ? "Example verified" : "Preview verification"}</span>
              </button>
            </div>
          </div>

          {/* Card 3: Outreach & Trends mini sparkline */}
          <div className="flex flex-col justify-between rounded-[14px] border border-line bg-surface p-6">
            <div>
              <div className="flex items-center justify-between">
                <Badge tone="neutral">04 · Outreach &amp; trends</Badge>
                <div className="flex gap-1.5 text-accent">
                  <Globe className="h-4 w-4" aria-hidden />
                  <LineChart className="h-4 w-4" aria-hidden />
                </div>
              </div>
              <p className="mt-2.5 text-[13px] text-ink-2">
                Track cited domains and share of voice.
              </p>

              <div className="mt-4 rounded-[8px] border border-line bg-canvas p-3">
                <svg viewBox="0 0 210 60" className="w-full overflow-visible" aria-hidden>
                  <path d={sparkPath} fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" />
                  <circle cx="192" cy={52 - (68 / 100) * 44} r="3.5" fill="var(--accent)" />
                  <text x="196" y={52 - (68 / 100) * 44 + 4} fill="var(--accent)" fontSize="11" fontFamily="monospace">
                    68%
                  </text>
                </svg>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {SPARK_DOMAINS.map((domain) => (
                <span
                  key={domain}
                  className="rounded-[6px] border border-line bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink-2"
                >
                  {domain}
                </span>
              ))}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
