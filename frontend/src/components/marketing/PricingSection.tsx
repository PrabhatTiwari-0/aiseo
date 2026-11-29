"use client";

import { Check } from "lucide-react";
import { useState } from "react";

import { Container } from "@/components/layout/Container";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";

const PLANS = [
  {
    name: "Free Scanner",
    monthly: 0,
    annual: 0,
    audience: "Lead-gen & instant diagnostics",
    cta: "Run Free Audit",
    href: "#demo",
    featured: false,
    features: [
      "Deterministic robots.txt & SSR HTML audit",
      "JSON-LD & /llms.txt inspection",
      "Up to 3 buyer-intent prompt probes",
      "Exportable Markdown summary",
    ],
  },
  {
    name: "Starter",
    monthly: 49,
    annual: 39,
    audience: "Single-brand founders & indie SaaS",
    cta: "Open Workspace",
    href: "/workspace",
    featured: false,
    features: [
      "1 brand workspace, 15 weekly prompts",
      "Gemini Search Grounding + 1 additional engine",
      "Generated /llms.txt, JSON-LD & Q&A rewrites",
      "30-day score & citation history",
    ],
  },
  {
    name: "Growth",
    monthly: 149,
    annual: 119,
    audience: "Marketing teams competing across engines",
    cta: "Start in Workspace",
    href: "/workspace",
    featured: true,
    features: [
      "3 brand workspaces, 50 daily prompts",
      "All 3 engines: Gemini, Perplexity & OpenAI",
      "Headless Chrome JS-vs-HTML diffing",
      "Citation Outreach CRM & PDF Gap Reports",
    ],
  },
  {
    name: "Agency",
    monthly: 299,
    annual: 239,
    audience: "GEO & SEO agencies running client sprints",
    cta: "Explore Agency Mode",
    href: "/workspace",
    featured: false,
    features: [
      "10+ client workspaces & brand trend lines",
      "White-label executive PDF gap decks",
      "24h prompt response cache to protect margins",
      "Full API & SSE streaming access",
    ],
  },
];

export function PricingSection() {
  const [annual, setAnnual] = useState(true);

  return (
    <section id="pricing" className="border-t border-line py-20 sm:py-24">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
              Pricing &amp; Plans
            </div>
            <h2 className="mt-3 text-[32px] font-medium leading-[1.12] tracking-[-0.02em] text-ink sm:text-[40px]">
              Built around grounded search unit economics.
            </h2>
            <p className="mt-3 text-[15px] text-ink-2">
              Deterministic technical audits cost zero API credits. Subscription tiers scale cleanly with tracked grounded prompts and brand workspaces.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-[8px] border border-line bg-surface p-1 text-[13px]">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={`rounded-[6px] px-3 py-1.5 font-medium transition-colors ${
                !annual ? "bg-subtle text-ink" : "text-ink-2 hover:text-ink"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={`rounded-[6px] px-3 py-1.5 font-medium transition-colors ${
                annual ? "bg-subtle text-ink" : "text-ink-2 hover:text-ink"
              }`}
            >
              Annual <span className="font-mono text-[11px] text-accent">-20%</span>
            </button>
          </div>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((plan) => {
            const price = annual ? plan.annual : plan.monthly;
            return (
              <div
                key={plan.name}
                className={`flex flex-col justify-between rounded-[12px] border p-6 ${
                  plan.featured
                    ? "border-accent bg-surface shadow-quiet-lg"
                    : "border-line bg-surface"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[17px] font-semibold text-ink">{plan.name}</h3>
                    {plan.featured && (
                      <Badge tone="accent" mono>Recommended</Badge>
                    )}
                  </div>
                  <p className="mt-1.5 text-[13px] text-ink-2">{plan.audience}</p>

                  <div className="mt-5 flex items-baseline gap-1">
                    <span className="font-mono text-[32px] font-semibold tabular-nums text-ink">
                      ${price}
                    </span>
                    <span className="text-[13px] text-muted">/month</span>
                  </div>

                  <ul className="mt-6 space-y-2.5 border-t border-line pt-5 text-[13px] text-ink-2">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <ButtonLink
                  href={plan.href}
                  variant={plan.featured ? "primary" : "secondary"}
                  size="md"
                  className="mt-6 w-full"
                >
                  {plan.cta}
                </ButtonLink>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-line bg-subtle px-5 py-4 text-[13px]">
          <div>
            <strong className="font-medium text-ink">Running a productized GEO agency?</strong>{" "}
            <span className="text-ink-2">
              Use the PDF Gap Report &amp; Fix Studio to deliver fixed-scope 30-Day AI Readiness Sprints ($1,000–$2,500), then retain clients on monthly monitoring.
            </span>
          </div>
          <ButtonLink href="/workspace" variant="outline" size="sm">
            Try Agency Tools
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}
