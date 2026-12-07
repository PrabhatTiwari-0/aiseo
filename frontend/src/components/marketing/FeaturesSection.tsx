import { FileCode2, Globe, LineChart, Network } from "lucide-react";

import { Container } from "@/components/layout/Container";
import { DynamicHeroOrbit } from "@/components/three/DynamicScenes";
import { Badge } from "@/components/ui/Badge";

const SITE_CHECKS = [
  { name: "AI bots allowed in", detail: "robots.txt rules for OAI-SearchBot, GPTBot, PerplexityBot, ClaudeBot, Google-Extended and Bingbot" },
  { name: "Readable without JavaScript", detail: "How much of your page exists in the raw HTML crawlers fetch" },
  { name: "Structured data", detail: "Organization, Product/SoftwareApplication and FAQPage JSON-LD" },
  { name: "/llms.txt guide for AI", detail: "Whether it exists, is plain text, and links your key pages" },
  { name: "Answer-ready content", detail: "Question headings, comparison tables or lists, and stated pricing" },
];

const ANSWER_SIGNALS = [
  "Whether each AI engine mentions your brand, and at what rank",
  "Which competitors it recommends instead",
  "The websites it quotes as sources",
  "What it searched for before answering",
  "Wrong facts about you, such as outdated pricing",
];

export function FeaturesSection() {
  return (
    <section id="capabilities" className="border-t border-line py-20 sm:py-24">
      <Container className="space-y-16">
        <div className="max-w-2xl">
          <h2 className="font-display text-[34px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[42px]">
            Engineered for technical SEOs, founders, and GEO agencies.
          </h2>
        </div>

        {/* 1. AI answers */}
        <div className="grid gap-8 rounded-[14px] border border-line bg-surface p-6 sm:p-10 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-6">
            <Badge tone="neutral" mono>01 · AI answers</Badge>
            <h3 className="text-[24px] font-medium leading-tight text-ink">
              See what AI engines tell your buyers, question by question.
            </h3>
            <p className="text-[15px] leading-relaxed text-ink-2">
              AISEO asks Gemini, Perplexity and ChatGPT Search the questions your buyers ask, then shows every answer in
              full with your brand and competitors highlighted. The Answer Orbit maps them all at once: each line is
              one answer, and the closer a brand sits to the centre, the higher it was ranked.
            </p>
            <ul className="space-y-2 pt-1">
              {ANSWER_SIGNALS.map((signal) => (
                <li key={signal} className="flex items-start gap-2.5 text-[14px] text-ink">
                  <Network className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
                  {signal}
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:col-span-6">
            <DynamicHeroOrbit />
          </div>
        </div>

        {/* 2. Site audit */}
        <div className="grid gap-8 rounded-[14px] border border-line bg-surface p-6 sm:p-10 lg:grid-cols-12 lg:items-center">
          <ol className="space-y-2 lg:order-2 lg:col-span-6">
            {SITE_CHECKS.map((check, i) => (
              <li key={check.name} className="flex gap-3 rounded-[10px] border border-line bg-canvas px-4 py-3">
                <span className="font-mono text-[12px] text-accent">{String(i + 1).padStart(2, "0")}</span>
                <span>
                  <span className="block text-[14px] font-medium text-ink">{check.name}</span>
                  <span className="block text-[13px] text-ink-2">{check.detail}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="space-y-4 lg:order-1 lg:col-span-6">
            <Badge tone="neutral" mono>02 · Technical site audit</Badge>
            <h3 className="text-[24px] font-medium leading-tight text-ink">
              Find out whether AI crawlers can read your site at all.
            </h3>
            <p className="text-[15px] leading-relaxed text-ink-2">
              Five deterministic checks add up to a 0–100 readiness score, broken down so you can see exactly where
              points are lost. Checks run against your live site at no cost, with an optional headless-browser
              comparison of raw HTML against the rendered page.
            </p>
          </div>
        </div>

        {/* 3 & 4. Action plan, outreach and reporting */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-[14px] border border-line bg-surface p-6 sm:p-8">
            <FileCode2 className="h-5 w-5 text-accent" aria-hidden />
            <Badge tone="neutral" mono className="mt-3">03 · Action plan</Badge>
            <h3 className="mt-2 text-[20px] font-medium text-ink">Fixes in order of impact, with the code to ship.</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
              Every gap becomes a step with its effort and the points it wins back. Fixes such as /llms.txt, JSON-LD
              and robots.txt rules are generated from your own page, and a Verify button re-checks your live site
              after you deploy.
            </p>
          </div>
          <div className="rounded-[14px] border border-line bg-surface p-6 sm:p-8">
            <div className="flex gap-2 text-accent">
              <Globe className="h-5 w-5" aria-hidden />
              <LineChart className="h-5 w-5" aria-hidden />
            </div>
            <Badge tone="neutral" mono className="mt-3">04 · Outreach &amp; reporting</Badge>
            <h3 className="mt-2 text-[20px] font-medium text-ink">Know which sites to get listed on, and track progress.</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
              The sites AI engines quote become an outreach list you can track. Re-scan to follow your scores over
              time, and export a PDF or Markdown report to share.
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
