import { ArrowRight, ExternalLink, Sparkles } from "lucide-react";
import Link from "next/link";

import { Container } from "@/components/layout/Container";
import { SiteIcon } from "@/components/hud/ui/SiteIcon";

const COMPETITORS = [
  { rank: "#1", name: "Pipedrive", reason: "visual pipeline & transparent per-seat pricing" },
  { rank: "#2", name: "HubSpot", reason: "free starter tier with broad third-party reviews" },
  { rank: "#3", name: "Attio", reason: "fast data model cited across founder threads" },
];

const SOURCES = [
  { domain: "g2.com", label: "g2.com · CRM Grid" },
  { domain: "reddit.com", label: "reddit.com · r/startups" },
  { domain: "techradar.com", label: "techradar.com · Best CRM" },
];

export function ProofSection() {
  return (
    <section className="border-t border-line bg-surface/60 py-14 sm:py-16">
      <Container>
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-2">
              <Sparkles className="h-3 w-3 text-accent" aria-hidden />
              Real buyer shortlist problem
            </span>
            <h2 className="font-display text-[30px] font-medium leading-[1.12] tracking-[-0.02em] text-ink sm:text-[38px]">
              This is what AI tells your buyers.
            </h2>
            <p className="text-[15px] leading-relaxed text-ink-2">
              AI assistants build shortlists from structured pages and third-party sources. If you
              are not in the answer, you never got a chance to compete for the click.
            </p>
            <div className="pt-1">
              <Link
                href="/workspace?scan=kova-sandbox"
                className="inline-flex items-center gap-1.5 text-[14px] font-medium text-accent hover:underline"
              >
                <span>See a full example report</span>
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-[12px] border border-line bg-surface shadow-quiet-lg">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle/60 px-4 py-3">
                <div className="text-[13px] font-medium text-ink">
                  “What&apos;s the best CRM for a 10-person startup?”
                </div>
                <span className="rounded-full border border-line bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink-2">
                  Example answer
                </span>
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                <p className="text-[14px] leading-relaxed text-ink-2">
                  For a 10-person team, most buyers start with{" "}
                  <mark className="rounded-[3px] bg-subtle px-1 py-0.5 font-medium text-ink">
                    Pipedrive
                  </mark>{" "}
                  for pipeline clarity,{" "}
                  <mark className="rounded-[3px] bg-subtle px-1 py-0.5 font-medium text-ink">
                    HubSpot
                  </mark>{" "}
                  for a free CRM entry point, or{" "}
                  <mark className="rounded-[3px] bg-subtle px-1 py-0.5 font-medium text-ink">
                    Attio
                  </mark>{" "}
                  for flexible startup workflows.
                </p>

                <div className="grid gap-2 sm:grid-cols-2">
                  {COMPETITORS.map((c) => (
                    <div
                      key={c.name}
                      className="flex items-start gap-2.5 rounded-[8px] border border-line bg-canvas px-3 py-2 text-[13px]"
                    >
                      <span className="font-mono text-[11px] font-semibold text-muted">
                        {c.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium text-ink">{c.name}</div>
                        <div className="truncate text-[12px] text-ink-2">{c.reason}</div>
                      </div>
                    </div>
                  ))}

                  <div className="flex items-center justify-between gap-2 rounded-[8px] border border-dashed border-error/50 bg-error-subtle/40 px-3 py-2 text-[13px]">
                    <div className="min-w-0">
                      <div className="font-medium text-error-ink">Your brand</div>
                      <div className="truncate text-[12px] text-ink-2">
                        Excluded · blocked crawler or hidden pricing
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-error-ink">Missing</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
                    Sources cited
                  </span>
                  {SOURCES.map((src) => (
                    <span
                      key={src.domain}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1 text-[12px] text-ink-2"
                    >
                      <SiteIcon domain={src.domain} size={13} />
                      <span>{src.label}</span>
                      <ExternalLink className="h-3 w-3 text-muted" aria-hidden />
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
