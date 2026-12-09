import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/Container";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { getBackendUrl } from "@/lib/backendUrl";

export const dynamic = "force-dynamic";

interface PublicScorecard {
  scan_id: string;
  brand_name: string;
  url: string;
  overall_score: number;
  readiness_score: number;
  visibility_score: number | null;
  engines: Record<string, boolean>;
  created_at: string;
}

async function loadPublicScorecard(id: string): Promise<PublicScorecard | null> {
  const backend = getBackendUrl();
  try {
    const res = await fetch(`${backend}/api/scans/${encodeURIComponent(id)}/public`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicScorecard;
  } catch {
    return null;
  }
}

export async function generateMetadata(context: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await context.params;
  const card = await loadPublicScorecard(id);
  return {
    title: card ? `${card.brand_name} AI Visibility Scorecard — OpticGEO` : "Scorecard — OpticGEO",
    description: card
      ? `Readiness ${card.readiness_score}/100 and AI search visibility summary for ${card.brand_name}.`
      : "Public OpticGEO scorecard summary.",
    robots: { index: false, follow: false },
    openGraph: card
      ? {
          images: [`/api/scorecard/${encodeURIComponent(id)}`],
        }
      : undefined,
  };
}

export default async function PublicScorecardPage(context: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await context.params;
  const card = await loadPublicScorecard(id);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Navbar />
      <main className="flex-1 py-14 sm:py-20">
        <Container className="max-w-3xl">
          {!card ? (
            <div className="rounded-[12px] border border-line bg-surface p-8 text-center">
              <h1 className="font-display text-[28px] font-medium text-ink">
                Scorecard unavailable
              </h1>
              <p className="mt-2 text-[14px] text-ink-2">
                This report hasn&apos;t been shared publicly or no longer exists.
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <Link
                  href="/"
                  className="inline-flex h-9 items-center rounded-[8px] bg-accent-solid px-4 text-[13px] font-medium text-white hover:bg-accent-hover dark:text-accent-fg"
                >
                  Check your own site →
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="rounded-[14px] border border-line bg-surface p-6 shadow-quiet sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
                      Shared OpticGEO Scorecard
                    </span>
                    <h1 className="mt-1 font-display text-[32px] font-medium leading-tight text-ink sm:text-[38px]">
                      {card.brand_name}
                    </h1>
                    <p className="mt-1 font-mono text-[13px] text-ink-2">{card.url}</p>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-[12px] text-muted">
                      {card.created_at.slice(0, 10)}
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  <div className="rounded-[10px] border border-line bg-canvas p-4">
                    <div className="text-[12px] text-muted">Overall score</div>
                    <div className="mt-1 font-mono text-[32px] font-semibold tabular-nums text-ink">
                      {card.overall_score}
                      <span className="text-[14px] font-normal text-muted">/100</span>
                    </div>
                  </div>
                  <div className="rounded-[10px] border border-line bg-canvas p-4">
                    <div className="text-[12px] text-muted">Site readiness</div>
                    <div className="mt-1 font-mono text-[32px] font-semibold tabular-nums text-ink">
                      {card.readiness_score}
                      <span className="text-[14px] font-normal text-muted">/100</span>
                    </div>
                  </div>
                  <div className="rounded-[10px] border border-line bg-canvas p-4">
                    <div className="text-[12px] text-muted">AI visibility</div>
                    <div className="mt-1 font-mono text-[32px] font-semibold tabular-nums text-ink">
                      {card.visibility_score !== null ? (
                        <>
                          {card.visibility_score}
                          <span className="text-[14px] font-normal text-muted">/100</span>
                        </>
                      ) : (
                        <span className="font-sans text-[18px] font-medium text-ink-2">
                          Readiness only
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-6 border-t border-line pt-5">
                  <div className="mb-2.5 text-[12px] font-medium text-muted">
                    Engines checked
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(card.engines).length > 0 ? (
                      Object.entries(card.engines).map(([eng, mentioned]) => (
                        <span
                          key={eng}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium capitalize ${
                            mentioned
                              ? "border-success/40 bg-success-subtle text-success-ink"
                              : "border-line bg-canvas text-ink-2"
                          }`}
                        >
                          <span>{eng}</span>
                          <span>· {mentioned ? "Mentioned" : "Not mentioned"}</span>
                        </span>
                      ))
                    ) : (
                      <span className="text-[13px] text-ink-2">Site readiness audit only</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-line bg-surface px-5 py-4">
                <p className="text-[14px] text-ink-2">
                  Want to check if ChatGPT, Perplexity, and Gemini can read your site?
                </p>
                <Link
                  href="/#top"
                  className="inline-flex h-9 items-center rounded-[8px] bg-accent-solid px-4 text-[13px] font-medium text-white hover:bg-accent-hover dark:text-accent-fg"
                >
                  Run a free 5-second X-ray →
                </Link>
              </div>
            </div>
          )}
        </Container>
      </main>
      <Footer />
    </div>
  );
}
