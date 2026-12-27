import { supportEmail } from "@/lib/site";
import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/Container";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";

export const metadata: Metadata = {
  title: "Privacy Policy — OpticGEO",
  description:
    "How OpticGEO handles scanned websites, prompts, account details, API keys, and billing information.",
};

const SECTIONS = [
  {
    title: "1. What we collect",
    body: [
      "When you run a quick audit or full scan, OpticGEO fetches publicly accessible pages from the URL you submit (such as HTML, robots.txt, sitemap metadata, and /llms.txt) and stores the resulting diagnostic report, generated fix files, and prompt responses.",
      "Optional site crawls store discovered links, link text, response timings and page findings in your private report. You can also choose to check external destinations.",
      "Optional Web Vitals monitoring sends metric names, values, random measurement IDs and device class. It omits page URLs and respects Do Not Track and Global Privacy Control. Reports use up to 30,000 observations from the last 28 days. Older samples are cleared on the next submission. Disabling monitoring deletes the samples.",
      "We count daily home and signup page views, registrations and completed scans. These totals contain no visitor identifiers. Page view counting respects your browser’s Do Not Track setting.",
      "If you create an account, we store your email address, optional display name, hashed password, subscription tier, and monthly scan and AI check usage counts.",
    ],
  },
  {
    title: "2. Optional engine API keys (BYOK)",
    body: [
      "Paid plans that allow Bring-Your-Own-Key (BYOK) let you supply your own Gemini, Perplexity, or OpenAI API keys for higher probe volume. Your keys are used solely to execute AI search queries you trigger or schedule.",
      "OpticGEO does not sell, rent, or use your private prompts, competitor lists, or API keys to train third-party models.",
    ],
  },
  {
    title: "3. Public scorecards & scheduled scans",
    body: [
      "Reports remain scoped to your workspace unless you explicitly turn on public sharing for a scan or open the built-in read-only example report.",
      "If you opt into weekly emails for a schedule, we send your site readiness and a private report link to your account email. You can opt out in Settings.",
      "If you configure daily or weekly scheduled scans, our background scheduler re-runs your saved scan configuration at the cadence you choose while your plan allows it, until you pause or delete the schedule.",
    ],
  },
  {
    title: "4. Payments & third-party processors",
    body: [
      "Subscription payments are processed by Stripe. OpticGEO does not store raw credit card numbers on our servers.",
      "When you run live AI visibility probes, your prompt strings are sent to the AI search providers configured for your scan (Google Gemini, Perplexity, and/or OpenAI).",
    ],
  },
  {
    title: "5. Retention, deletion & contact",
    body: [
      "You can delete individual scan reports, outreach targets, and schedules inside your workspace at any time.",
      `For account deletion or privacy inquiries, email ${supportEmail}.`,
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Navbar />
      <main className="legal-page flex-1 py-12 sm:py-20">
        <Container className="max-w-3xl">
          <p className="eyebrow">Legal</p>
          <h1 className="mt-2 font-display text-[36px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[44px]">
            Privacy Policy
          </h1>
          <p className="mt-3 text-[14px] text-muted">Effective date: December 2026</p>
          <p className="mt-5 text-[16px] leading-relaxed text-ink-2">
            OpticGEO helps teams inspect whether AI crawlers and answer engines can read, understand,
            and recommend their websites. This policy explains what data we collect when you use the
            product and how we handle it.
          </p>

          <div className="mt-10 space-y-8 border-t border-line pt-8">
            {SECTIONS.map((section) => (
              <section key={section.title} className="space-y-2.5">
                <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-ink">
                  {section.title}
                </h2>
                {section.body.map((paragraph) => (
                  <p key={paragraph} className="text-[15px] leading-relaxed text-ink-2">
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap gap-4 border-t border-line pt-6 text-[13px] text-ink-2">
            <Link href="/terms" className="text-accent hover:underline">
              Read Terms of Service →
            </Link>
            <Link href="/" className="hover:text-ink">
              Back to home
            </Link>
          </div>
        </Container>
      </main>
      <Footer />
    </div>
  );
}
