import { supportEmail } from "@/lib/site";
import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/Container";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";

export const metadata: Metadata = {
  title: "Terms of Service — OpticGEO",
  description:
    "Terms governing your use of OpticGEO website diagnostics, AI search monitoring, and subscription plans.",
};

const SECTIONS = [
  {
    title: "1. Authorized use & domain scanning",
    body: [
      "You agree to scan only websites you own, operate, or have authorization to evaluate, and not to use OpticGEO to probe private, internal, or restricted network endpoints.",
      "OpticGEO blocks local, loopback, and private-network targets by default to protect service integrity.",
    ],
  },
  {
    title: "2. Diagnostic & AI visibility measurements",
    body: [
      "Site readiness checks analyze publicly fetched HTML, HTTP headers, robots.txt, /llms.txt, and structured JSON-LD markup at the time of the scan.",
      "AI engine answers and citation ranks reflect third-party model outputs at the moment of querying. When no live AI engine key is connected, workspace results run in simulated mode and are labeled Simulated — they are illustrative previews rather than live market share measurements.",
    ],
  },
  {
    title: "3. Plans, usage limits & billing",
    body: [
      "Monthly scan quotas, AI check limits, brand workspaces, and engine access are governed by your active plan tier as published on our Pricing page.",
      "Paid subscriptions renew monthly or annually until canceled. Use Manage billing in Settings to change plans or cancel renewal. Access continues through the paid period for scheduled cancellations. Past-due subscriptions revert to Free until payment is resolved.",
    ],
  },
  {
    title: "4. Generated code fixes & deliverables",
    body: [
      "You retain ownership of generated /llms.txt files, JSON-LD snippets, robots.txt suggestions, PDF reports, and outreach notes created for your domains.",
      "You are responsible for reviewing and testing any configuration or markup changes before deploying them to production.",
    ],
  },
  {
    title: "5. Limitation of liability & contact",
    body: [
      "OpticGEO is provided on an as-is basis without guarantee of specific search rankings or third-party AI citation placement.",
      `Questions about these terms can be sent to ${supportEmail}.`,
    ],
  },
];

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Navbar />
      <main className="flex-1 py-16 sm:py-20">
        <Container className="max-w-3xl">
          <p className="text-[11px] uppercase tracking-[0.08em] text-muted">Legal</p>
          <h1 className="mt-2 font-display text-[36px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[44px]">
            Terms of Service
          </h1>
          <p className="mt-3 text-[14px] text-muted">Effective date: December 2026</p>
          <p className="mt-5 text-[16px] leading-relaxed text-ink-2">
            By using OpticGEO, running website audits, or subscribing to a paid monitoring plan, you
            agree to the terms below.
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
            <Link href="/privacy" className="text-accent hover:underline">
              Read Privacy Policy →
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
