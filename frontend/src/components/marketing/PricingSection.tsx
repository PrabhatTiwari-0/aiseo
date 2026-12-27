"use client";

import { supportEmail } from "@/lib/site";
import { Check, Loader2, Minus } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Container } from "@/components/layout/Container";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { fetchBillingPlans, startStripeCheckout } from "@/lib/api";
import { PLAN_NAME, PLAN_ORDER, useSessionUser } from "@/lib/useSessionUser";
import type { BillingPlan, PlanTier } from "@/types/aiseo";

const DEFAULT_PLANS: BillingPlan[] = [
  {
    tier: "free",
    monthly_price_usd: 0,
    annual_price_usd: 0,
    max_brands: 1,
    max_prompts_per_scan: 3,
    monthly_scan_quota: 5,
    monthly_probe_quota: 15,
    allowed_engines: ["gemini"],
    allow_js_diff: false,
    allow_pdf_export: false,
    allow_outreach: false,
    allow_byok: false,
  },
  {
    tier: "starter",
    monthly_price_usd: 49,
    annual_price_usd: 39,
    max_brands: 1,
    max_prompts_per_scan: 15,
    monthly_scan_quota: 60,
    monthly_probe_quota: 150,
    allowed_engines: ["gemini", "perplexity"],
    allow_js_diff: false,
    allow_pdf_export: false,
    allow_outreach: true,
    allow_byok: false,
  },
  {
    tier: "growth",
    monthly_price_usd: 149,
    annual_price_usd: 119,
    max_brands: 3,
    max_prompts_per_scan: 50,
    monthly_scan_quota: 300,
    monthly_probe_quota: 500,
    allowed_engines: ["gemini", "perplexity", "openai"],
    allow_js_diff: true,
    allow_pdf_export: true,
    allow_outreach: true,
    allow_byok: true,
  },
  {
    tier: "agency",
    monthly_price_usd: 299,
    annual_price_usd: 239,
    max_brands: 25,
    max_prompts_per_scan: 100,
    monthly_scan_quota: 2000,
    monthly_probe_quota: 1500,
    allowed_engines: ["gemini", "perplexity", "openai"],
    allow_js_diff: true,
    allow_pdf_export: true,
    allow_outreach: true,
    allow_byok: true,
  },
];

const PLAN_COPY: Record<
  PlanTier,
  { name: string; audience: string; cta: string; href: string; featured: boolean }
> = {
  free: {
    name: "Free",
    audience: "Instant site diagnostics",
    cta: "Start free",
    href: "/signup",
    featured: false,
  },
  starter: {
    name: "Starter",
    audience: "Small businesses",
    cta: "Start Starter",
    href: "/signup?plan=starter",
    featured: false,
  },
  growth: {
    name: "Growth",
    audience: "Growing marketing teams",
    cta: "Start Growth",
    href: "/signup?plan=growth",
    featured: true,
  },
  agency: {
    name: "Agency",
    audience: "Client GEO agencies",
    cta: "Explore Agency",
    href: "/signup?plan=agency",
    featured: false,
  },
};

function formatEngines(engines: BillingPlan["allowed_engines"]): string {
  if (engines.length >= 3) return "All 3 AI engines";
  if (engines.length === 2) return "2 engines (Gemini + Perplexity)";
  return "1 engine (Gemini)";
}

function buildPlanFeatures(plan: BillingPlan): string[] {
  const brandLabel = plan.max_brands === 1 ? "1 site / brand" : `${plan.max_brands} brands`;
  const list = [
    `${brandLabel} · ${plan.monthly_scan_quota.toLocaleString()} scans/mo`,
    `${plan.monthly_probe_quota.toLocaleString()} AI checks/mo${plan.allow_byok ? " + BYOK" : ""}`,
    formatEngines(plan.allowed_engines),
  ];
  if (plan.allow_pdf_export) {
    list.push("Outreach board & PDF report");
  } else if (plan.allow_outreach) {
    list.push("Citation outreach board");
  } else {
    list.push("Copy-paste /llms.txt & JSON-LD fixes");
  }
  return list;
}

function CellValue({ val }: { val: string | boolean }) {
  if (val === true) {
    return <Check className="mx-auto h-4 w-4 text-success" aria-label="Included" />;
  }
  if (val === false) {
    return <Minus className="mx-auto h-4 w-4 text-muted/60" aria-label="Not included" />;
  }
  return <span className="text-[12px] text-ink-2">{val}</span>;
}

export function PricingSection({
  compact = false,
  headingAs = "h2",
}: {
  compact?: boolean;
  headingAs?: "h1" | "h2";
}) {
  const Heading = headingAs;
  const [mobilePlan, setMobilePlan] = useState<PlanTier>("free");
  const [annual, setAnnual] = useState(false);
  const [showMatrix, setShowMatrix] = useState(!compact);
  const [billingPlans, setBillingPlans] = useState<BillingPlan[]>(DEFAULT_PLANS);
  const billingReady = Boolean(billingPlans[0]?.billing_ready);
  const session = useSessionUser();
  const userTier: PlanTier | null = session.status === "user" ? session.user.plan_tier : null;
  const [upgrading, setUpgrading] = useState<PlanTier | null>(null);
  const [upgradeNotice, setUpgradeNotice] = useState<{ tier: PlanTier; text: string; contact?: boolean } | null>(
    null,
  );

  const upgradeTo = async (tier: PlanTier) => {
    setUpgrading(tier);
    setUpgradeNotice(null);
    try {
      const url = await startStripeCheckout(tier, annual);
      if (url) {
        window.location.href = url;
        return;
      }
      setUpgradeNotice({ tier, text: "Online checkout isn't switched on yet.", contact: true });
    } catch (err) {
      setUpgradeNotice({ tier, text: err instanceof Error ? err.message : "Couldn't start checkout. Try again." });
    } finally {
      setUpgrading(null);
    }
  };

  useEffect(() => {
    let active = true;
    fetchBillingPlans()
      .then((plans) => {
        if (active && plans.length === 4) {
          setBillingPlans(plans);
        }
      })
      .catch(() => {
        // Keep exact default entitlements copy if API is unreachable during static preview.
      });
    return () => {
      active = false;
    };
  }, []);

  const cards = useMemo(
    () =>
      billingPlans.map((plan) => {
        const copy = PLAN_COPY[plan.tier];
        return {
          plan,
          ...copy,
          features: buildPlanFeatures(plan),
        };
      }),
    [billingPlans],
  );

  const comparisonRows = useMemo<
    Array<{
      feature: string;
      values: [string | boolean, string | boolean, string | boolean, string | boolean];
    }>
  >(() => {
    const byTier = new Map(billingPlans.map((p) => [p.tier, p]));
    const order: PlanTier[] = ["free", "starter", "growth", "agency"];
    const tuple = <T,>(getter: (p: BillingPlan) => T): [T, T, T, T] =>
      order.map((t) => getter(byTier.get(t) ?? DEFAULT_PLANS[order.indexOf(t)])) as [T, T, T, T];

    return [
      {
        feature: "Site AI-readiness audit and copy-paste fixes",
        values: [true, true, true, true],
      },
      {
        feature: "Workspaces / brands",
        values: tuple((p) => (p.max_brands === 1 ? "1 brand" : `${p.max_brands} brands`)),
      },
      {
        feature: "Scans per month",
        values: tuple((p) => `${p.monthly_scan_quota.toLocaleString()}/mo`),
      },
      {
        feature: "AI checks per month",
        values: tuple((p) => `${p.monthly_probe_quota.toLocaleString()}/mo${p.allow_byok ? " + BYOK" : ""}`),
      },
      {
        feature: "Questions per scan",
        values: tuple((p) => `Up to ${p.max_prompts_per_scan}`),
      },
      {
        feature: "AI search engines",
        values: tuple((p) =>
          p.allowed_engines.length >= 3
            ? p.allow_byok
              ? "All 3 + BYOK"
              : "All 3 engines"
            : `${p.allowed_engines.length} engine${p.allowed_engines.length > 1 ? "s" : ""}`,
        ),
      },
      {
        feature: "Live browser vs raw HTML diff",
        values: tuple((p) => p.allow_js_diff),
      },
      {
        feature: "Citation outreach board",
        values: tuple((p) => p.allow_outreach),
      },
      {
        feature: "Executive PDF gap reports",
        values: tuple((p) => p.allow_pdf_export),
      },
    ];
  }, [billingPlans]);

  return (
    <section id="pricing" className="relative isolate border-t border-line/60 py-12 sm:py-20">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <Heading className="font-display text-[34px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[42px]">
              {billingReady ? "Start free. Upgrade as you grow." : "Start with a free site audit."}
            </Heading>
            {!billingReady && <p className="mt-4 text-body text-ink-2">Free beta is open. Paid plans are shown for comparison and aren’t available for purchase yet.</p>}
          </div>

          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <div className="inline-flex items-center gap-1 rounded-[8px] border border-line bg-surface p-1 text-[13px]">
              <button
                type="button"
                aria-pressed={!annual}
                onClick={() => setAnnual(false)}
                className={`min-h-10 rounded-[6px] px-3 py-1.5 font-medium transition-colors ${
                  !annual ? "bg-subtle text-ink" : "text-ink-2 hover:text-ink"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={annual}
                onClick={() => setAnnual(true)}
                className={`min-h-10 rounded-[6px] px-3 py-1.5 font-medium transition-colors ${
                  annual ? "bg-subtle text-ink" : "text-ink-2 hover:text-ink"
                }`}
              >
                Annual <span className="text-[11px] text-accent">-20%</span>
              </button>
            </div>
            <span className="text-[11px] text-muted">
              {!billingReady ? "Preview prices" : annual ? "Billed annually · Save 20%" : "Billed monthly · Cancel anytime"}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-4 border-b border-line md:hidden" role="group" aria-label="Select a plan">
          {cards.map(({ name, plan }) => (
            <button type="button" key={plan.tier} aria-pressed={mobilePlan === plan.tier}
              className={`min-h-12 border-b-2 text-[13px] font-medium ${mobilePlan === plan.tier ? "border-accent text-accent-ink" : "border-transparent text-ink-2"}`}
              onClick={() => setMobilePlan(plan.tier)}>{name}</button>
          ))}
        </div>
        <div className="mt-4 grid gap-4 md:mt-10 md:grid-cols-2 lg:grid-cols-4">
          {cards.map((card) => {
            const price = annual ? card.plan.annual_price_usd : card.plan.monthly_price_usd;
            // Signed in: their own plan is the highlighted card; otherwise Free is.
            const rank = PLAN_ORDER.indexOf(card.plan.tier);
            const userRank = userTier ? PLAN_ORDER.indexOf(userTier) : -1;
            const isCurrent = userTier === card.plan.tier;
            const featured = userTier ? isCurrent : card.plan.tier === "free";

            return (
              <div
                key={card.plan.tier}
                className={`${mobilePlan === card.plan.tier ? "flex" : "hidden"} min-w-0 flex-col justify-between rounded-xl border bg-surface p-5 md:flex ${featured ? "border-accent" : "border-line"}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[17px] font-semibold text-ink">{card.name}</h2>
                    {isCurrent ? (
                      <Badge tone="accent">Your plan</Badge>
                    ) : (
                      !userTier &&
                      featured && <Badge tone="accent">Start here</Badge>
                    )}
                  </div>
                  <p className="mt-1.5 text-[13px] text-ink-2">{card.audience}</p>

                  <div className="mt-5">
                    <div className="flex items-baseline gap-1">
                      <span className="font-display text-[34px] font-medium tracking-[-0.04em] tabular-nums text-ink">
                        ${price}
                      </span>
                      <span className="text-[13px] text-muted">/month</span>
                    </div>
                    <div className="mt-0.5 text-[12px] text-muted">
                      {price === 0
                        ? "Free forever"
                        : annual
                          ? `Billed $${(price * 12).toLocaleString()} yearly`
                          : "Billed monthly"}
                    </div>
                  </div>

                  <ul className="mt-5 space-y-2.5 border-t border-line pt-5 text-[13px] text-ink-2">
                    {card.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {!billingReady && card.plan.tier !== "free" && !isCurrent ? (
                  <p className="mt-6 rounded-control border border-line px-3 py-3 text-center text-body-sm text-muted">Coming after beta</p>
                ) : !userTier ? (
                  <ButtonLink
                    href={annual && card.plan.tier !== "free" ? `${card.href}&annual=1` : card.href}
                    variant={featured ? "primary" : "secondary"}
                    size="md"
                    className="mt-6 w-full"
                  >
                    {card.cta}
                  </ButtonLink>
                ) : isCurrent ? (
                  <ButtonLink href="/workspace/settings" variant="secondary" size="md" className="mt-6 w-full">
                    Manage plan
                  </ButtonLink>
                ) : rank > userRank ? (
                  <div className="mt-6">
                    <Button
                      type="button"
                      variant={rank === userRank + 1 ? "primary" : "secondary"}
                      size="md"
                      className="w-full"
                      disabled={upgrading !== null}
                      onClick={() => upgradeTo(card.plan.tier)}
                    >
                      {upgrading === card.plan.tier && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                      <span>
                        {upgrading === card.plan.tier ? "Opening checkout…" : `Upgrade to ${PLAN_NAME[card.plan.tier]}`}
                      </span>
                    </Button>
                    {upgradeNotice?.tier === card.plan.tier && (
                      <p role="status" className="mt-2 text-[12px] leading-relaxed text-ink-2">
                        {upgradeNotice.text}{" "}
                        {upgradeNotice.contact && (
                          <a href={`mailto:${supportEmail}`} className="font-medium text-accent underline">
                            Contact us to upgrade
                          </a>
                        )}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-6 flex min-h-[40px] items-center justify-center text-[13px] text-muted">
                    Included in your plan
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {!compact && (
          <p className="mt-4 text-center text-[13px] text-ink-2">
            <strong className="font-medium text-ink">What&apos;s an AI check?</strong>{" "}
            One AI check = one buyer question asked to one AI engine. We ask it 3 times to see how often you&apos;re
            mentioned, and that still counts as 1 check.
          </p>
        )}

        {compact ? (
          <div className="mt-7 flex justify-center">
            <Link
              href="/pricing"
              className="rounded-[8px] border border-line bg-surface px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:border-accent/40 hover:bg-subtle"
            >
              Compare plans &amp; billing FAQ →
            </Link>
          </div>
        ) : (
          <>
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={() => setShowMatrix((v) => !v)}
                className="rounded-[8px] border border-line bg-surface px-4 py-2 text-[12px] text-ink-2 transition-colors hover:border-accent/40 hover:text-ink"
              >
                {showMatrix ? "Hide capability comparison" : "Compare all capabilities"}
              </button>
            </div>

            {showMatrix && (
              <div
                className="border border-line bg-surface mt-5 overflow-x-auto rounded-[16px]"
                tabIndex={0}
                role="region"
                aria-label="Plan comparison (scrolls sideways)"
              >
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead className="border-b border-line bg-subtle/50 text-ink">
                    <tr>
                      <th className="px-5 py-3 font-medium">Capability</th>
                      <th className="px-4 py-3 text-center font-medium">Free</th>
                      <th className="px-4 py-3 text-center font-medium">Starter</th>
                      <th className="px-4 py-3 text-center font-semibold text-accent">Growth</th>
                      <th className="px-4 py-3 text-center font-medium">Agency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {comparisonRows.map((row) => (
                      <tr key={row.feature} className="hover:bg-subtle/30">
                        <td className="px-5 py-3 text-ink">
                          {row.feature}
                          {row.feature === "AI checks per month" && (
                            <span
                              className="ml-1.5 cursor-help text-muted underline decoration-dotted underline-offset-2"
                              title="One buyer question asked to one AI engine (3 times) = 1 check"
                            >
                              What&apos;s an AI check?
                            </span>
                          )}
                        </td>
                        {row.values.map((val, idx) => (
                          <td key={`${row.feature}-${idx}`} className="px-4 py-3 text-center">
                            <CellValue val={val} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-line bg-surface rounded-[16px] px-5 py-4 text-[13px]">
              <div>
                <strong className="font-medium text-ink">Running a productized GEO agency?</strong>{" "}
                <span className="text-ink-2">
                  Use the PDF Gap Report, Outreach Board &amp; Action Plan fixes to deliver fixed-scope AI Readiness Sprints across up to 25 client brands.
                </span>
              </div>
              <ButtonLink href="/workspace?plan=agency" variant="outline" size="sm">
                Try Agency Tools
              </ButtonLink>
            </div>
          </>
        )}
      </Container>
    </section>
  );
}
