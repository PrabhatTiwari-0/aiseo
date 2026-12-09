import type { Metadata } from "next";

import { Container } from "@/components/layout/Container";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { PricingSection } from "@/components/marketing/PricingSection";

export const metadata: Metadata = {
  title: "Pricing — OpticGEO",
  description:
    "Compare OpticGEO Free, Starter, Growth, and Agency plans for AI crawler audits, grounded visibility checks, and copy-paste schema and /llms.txt fixes.",
};

const BILLING_FAQ = [
  {
    q: "What counts toward my monthly AI check quota?",
    a: "Each buyer question run on one AI engine equals one check (1 question × 1 engine × 1 scan). Technical site-readiness audits and generated code fixes are included across plans.",
  },
  {
    q: "What happens when I use simulated mode vs connected engines?",
    a: "Simulated mode lets you preview the workflow without API keys and is always labeled Simulated. Live checks query Google Gemini, Perplexity, or OpenAI Search depending on your plan.",
  },
  {
    q: "How does Bring-Your-Own-Key (BYOK) work on Growth and Agency?",
    a: "Add your own Gemini, Perplexity, or OpenAI API keys inside Scan settings to run checks beyond the included monthly quota.",
  },
  {
    q: "Can I switch plans or cancel anytime?",
    a: "Yes. You can upgrade or switch tiers directly from your workspace billing modal, and you can cancel future renewals before your next billing date.",
  },
];

export default function PricingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Navbar />
      <main className="flex-1">
        <PricingSection headingAs="h1" />

        <section className="border-t border-line bg-surface py-14 sm:py-16">
          <Container className="max-w-4xl">
            <h2 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[34px]">
              Billing &amp; plan questions
            </h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              {BILLING_FAQ.map((item) => (
                <div key={item.q} className="rounded-[12px] border border-line bg-canvas p-5">
                  <h3 className="text-[15px] font-semibold text-ink">{item.q}</h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{item.a}</p>
                </div>
              ))}
            </div>
          </Container>
        </section>
      </main>
      <Footer />
    </div>
  );
}
