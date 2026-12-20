"use client";

import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { Container } from "@/components/layout/Container";
import { LensMascot } from "@/components/lens/LensMascot";
import { Button } from "@/components/ui/Button";
import { EXAMPLE_SCAN_ID } from "@/lib/api";

/**
 * The example report's real action plan (build_action_plan on the kova-sandbox scan):
 * readiness at scan time and the points each fix restores. Keep in step with the backend.
 */
const EXAMPLE_SITE = "kovacrm.com";
const EXAMPLE_BEFORE = 69;
const EXAMPLE_FIXES = [
  { title: "Rewrite headings as buyer questions", effort: "1–2 hours", points: 13 },
  { title: "Add structured data (JSON-LD)", effort: "15 min", points: 10 },
  { title: "Publish an /llms.txt file", effort: "10 min", points: 5 },
  { title: "Let AI search bots into your site", effort: "5 min", points: 3 },
];
const EXAMPLE_AFTER = EXAMPLE_BEFORE + EXAMPLE_FIXES.reduce((sum, fix) => sum + fix.points, 0);

// Successive fixes fade from full accent so each segment stays distinguishable.
const SEGMENT_TINTS = ["bg-accent", "bg-accent/75", "bg-accent/55", "bg-accent/40"];

export function FinalCTA() {
  const focusHeroInput = () => {
    const input = document.getElementById("hero-url-input") as HTMLInputElement | null;
    if (input) {
      input.scrollIntoView({ behavior: "smooth", block: "center" });
      window.setTimeout(() => input.focus(), 350);
    } else {
      window.location.assign("/#top");
    }
  };

  return (
    <section data-scene className="relative isolate overflow-hidden border-t border-line/60 py-20 sm:py-28">
      <Container>
        <div className="relative">
        <div data-reveal="rise" className="glass overflow-hidden rounded-[22px] p-6 sm:p-10">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <LensMascot mood="happy" size={64} className="-ml-1" />
              <h2 className="font-display text-[32px] font-medium leading-[1.06] tracking-[-0.035em] text-ink sm:text-[44px]">
                Get on the shortlist.
              </h2>
              <p className="max-w-sm text-[15px] leading-relaxed text-ink-2">
                Every fix comes with the code to paste and a live re-check that it worked.
              </p>
              <Button type="button" variant="primary" size="lg" onClick={focusHeroInput}>
                <span>X-ray my site</span>
                <ArrowUpRight className="h-4 w-4" />
              </Button>
            </div>

            <figure className="lg:col-span-7" aria-labelledby="final-cta-example-caption">
              <figcaption
                id="final-cta-example-caption"
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
              >
                <span className="text-[13px] text-ink-2">
                  Example report · <span className="font-medium text-ink">{EXAMPLE_SITE}</span>
                </span>
                <Link
                  href={`/workspace?scan=${EXAMPLE_SCAN_ID}&tab=plan`}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-accent underline-offset-4 hover:underline"
                >
                  Open its action plan
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </figcaption>

              <div className="mt-5 text-[13px] text-ink-2">AI readiness</div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-display text-[34px] font-medium leading-none tabular-nums text-ink-2">
                  {EXAMPLE_BEFORE}
                </span>
                <ArrowRight className="h-4 w-4 self-center text-muted" aria-hidden />
                <span className="font-display text-[34px] font-medium leading-none tabular-nums text-ink">
                  {EXAMPLE_AFTER}
                </span>
                <span className="whitespace-nowrap text-[13px] text-muted">
                  /100 after {EXAMPLE_FIXES.length} fixes
                </span>
              </div>

              <div
                className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-subtle"
                role="img"
                aria-label={`Readiness ${EXAMPLE_BEFORE} today, ${EXAMPLE_AFTER} after the fixes below`}
              >
                <div className="h-full bg-ink-2/70" style={{ width: `${EXAMPLE_BEFORE}%` }} />
                {EXAMPLE_FIXES.map((fix, i) => (
                  <div
                    key={fix.title}
                    className={`h-full border-l border-surface ${SEGMENT_TINTS[i]}`}
                    style={{ width: `${fix.points}%` }}
                  />
                ))}
              </div>

              <table className="mt-5 w-full text-left text-[13px]">
                <thead className="sr-only">
                  <tr>
                    <th>Fix</th>
                    <th>Effort</th>
                    <th>Readiness points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-y border-line">
                  {EXAMPLE_FIXES.map((fix, i) => (
                    <tr key={fix.title}>
                      <td className="py-2.5 pr-3 text-ink">
                        <span className="inline-flex items-center gap-2.5">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${SEGMENT_TINTS[i]}`} aria-hidden />
                          {fix.title}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 text-ink-2">{fix.effort}</td>
                      <td className="whitespace-nowrap py-2.5 text-right font-medium tabular-nums text-accent-ink">
                        +{fix.points}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </figure>
          </div>
        </div>
        </div>
      </Container>
    </section>
  );
}
