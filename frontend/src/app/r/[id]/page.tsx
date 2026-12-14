import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/layout/Container";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { ENGINE_NAMES } from "@/lib/answerOrbit";
import { getBackendUrl } from "@/lib/backendUrl";
import type { EngineName } from "@/types/aiseo";

export const dynamic = "force-dynamic";

interface ScoreArea {
  category: string;
  label: string;
  earned: number;
  max_points: number;
  summary: string;
}

interface TopFix {
  title: string;
  effort: string;
  readiness_points: number;
}

interface PublicScorecard {
  scan_id: string;
  brand_name: string;
  url: string;
  created_at: string;
  visibility_measured: boolean;
  headline_label: string;
  headline_score: number;
  overall_score: number | null;
  readiness_score: number;
  visibility_score: number | null;
  engines: Record<string, boolean>;
  areas: ScoreArea[];
  top_fixes: TopFix[];
}

function engineLabel(engine: string): string {
  return ENGINE_NAMES[engine as EngineName] ?? engine;
}

function areaTone(earned: number, max: number): string {
  const ratio = max > 0 ? earned / max : 0;
  if (ratio >= 0.8) return "bg-success";
  if (ratio >= 0.5) return "bg-warning";
  return "bg-error";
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
      ? `${card.brand_name}: ${card.headline_label} ${card.headline_score}/100 on OpticGEO.`
      : "Public OpticGEO scorecard summary.",
    robots: { index: false, follow: false },
    openGraph: card
      ? {
          title: `${card.brand_name} — ${card.headline_label} ${card.headline_score}/100`,
          description: `How ready ${card.brand_name} is for AI search, checked by OpticGEO.`,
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
                    <span className="text-[11px] uppercase tracking-wider text-muted">
                      Shared OpticGEO Scorecard
                    </span>
                    <h1 className="mt-1 font-display text-[32px] font-medium leading-tight text-ink sm:text-[38px]">
                      {card.brand_name}
                    </h1>
                    <p className="mt-1 font-mono text-[13px] text-ink-2">{card.url}</p>
                  </div>
                  <div className="text-right">
                    <div className="text-[12px] text-muted">
                      {card.created_at.slice(0, 10)}
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
                  <div>
                    <div className="text-[13px] font-medium text-muted">{card.headline_label}</div>
                    <div className="mt-1 font-mono text-[56px] font-semibold leading-none tabular-nums text-ink">
                      {card.headline_score}
                      <span className="text-[18px] font-normal text-muted">/100</span>
                    </div>
                    {card.visibility_measured && card.visibility_score !== null && (
                      <div className="mt-2 text-[13px] text-ink-2">
                        Readiness <span className="tabular-nums text-ink">{card.readiness_score}</span>
                        {" · "}
                        Visibility <span className="tabular-nums text-ink">{card.visibility_score}</span>
                      </div>
                    )}
                  </div>
                  {card.visibility_measured ? (
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(card.engines).map(([eng, mentioned]) => (
                        <span
                          key={eng}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium ${
                            mentioned
                              ? "border-success/40 bg-success-subtle text-success-ink"
                              : "border-line bg-canvas text-ink-2"
                          }`}
                        >
                          {engineLabel(eng)} · {mentioned ? "Mentioned" : "Not mentioned"}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="max-w-[260px] text-[13px] text-ink-2">
                      Site check only. AI answers weren&apos;t checked for this report.
                    </p>
                  )}
                </div>

                {card.areas.length > 0 && (
                  <div className="mt-8 border-t border-line pt-5">
                    <h2 className="text-[13px] font-medium text-muted">Where the score comes from</h2>
                    <ul className="mt-3 divide-y divide-line">
                      {card.areas.map((area) => {
                        const pct = area.max_points > 0 ? (area.earned / area.max_points) * 100 : 0;
                        return (
                          <li key={area.category} className="py-3">
                            <div className="flex items-baseline justify-between gap-4">
                              <span className="text-[14px] font-medium text-ink">{area.label}</span>
                              <span className="font-mono text-[13px] tabular-nums text-ink-2">
                                {area.earned}
                                <span className="text-muted">/{area.max_points}</span>
                              </span>
                            </div>
                            <div
                              className="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle"
                              role="img"
                              aria-label={`${area.label}: ${area.earned} of ${area.max_points} points`}
                            >
                              <div
                                className={`h-full rounded-full ${areaTone(area.earned, area.max_points)}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            {area.summary && (
                              <p className="mt-1.5 text-[13px] text-ink-2">{area.summary}</p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {card.top_fixes.length > 0 && (
                  <div className="mt-6 border-t border-line pt-5">
                    <h2 className="text-[13px] font-medium text-muted">Biggest fixes left</h2>
                    <ol className="mt-3 space-y-2">
                      {card.top_fixes.map((fix) => (
                        <li
                          key={fix.title}
                          className="flex items-center justify-between gap-4 rounded-[10px] border border-line bg-canvas px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="text-[14px] font-medium text-ink">{fix.title}</div>
                            <div className="text-[12px] text-muted">About {fix.effort}</div>
                          </div>
                          <span className="shrink-0 font-mono text-[14px] font-semibold tabular-nums text-success-ink">
                            +{fix.readiness_points}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-line bg-surface px-5 py-4">
                <p className="text-[14px] text-ink-2">
                  See how ready your own site is for AI search.
                </p>
                <Link
                  href="/#top"
                  className="inline-flex h-9 items-center rounded-[8px] bg-accent-solid px-4 text-[13px] font-medium text-white hover:bg-accent-hover dark:text-accent-fg"
                >
                  Check your own site free →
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
