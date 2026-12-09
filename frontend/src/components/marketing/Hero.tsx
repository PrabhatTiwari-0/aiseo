"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Container } from "@/components/layout/Container";
import { mapQuickAuditToRegions, XRayHero } from "@/components/marketing/XRayHero";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getStoredToken, quickAudit, QuickAuditRateLimitError } from "@/lib/api";
import type { QuickAuditResponse } from "@/types/aiseo";

const ISSUE_CODE_LABELS: Record<string, string> = {
  crawlers: "AI bots blocked",
  rendering: "Content needs JavaScript",
  schema: "No structured data",
  llms_txt: "No /llms.txt guide",
  content: "No Q&A blocks",
};

function shortIssueLabel(label: string, code?: string): string {
  if (code && ISSUE_CODE_LABELS[code]) return ISSUE_CODE_LABELS[code];
  const l = label.toLowerCase();
  if (l.includes("llms.txt")) return "No /llms.txt guide";
  if (l.includes("robots") || l.includes("blocked")) return "AI bots blocked";
  if (l.includes("json-ld") || l.includes("schema")) return "No structured data";
  if (/\bjavascript\b|\bjs\b|raw html|js-rendering/.test(l)) return "Content needs JavaScript";
  if (l.includes("answer-first") || l.includes("q&a")) return "No Q&A blocks";
  return label.split(" ").slice(0, 4).join(" ");
}

export function Hero() {
  const [urlInput, setUrlInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    setSignedIn(Boolean(getStoredToken()));
  }, []);
  const [result, setResult] = useState<QuickAuditResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    setRateLimited(false);
    setResult(null);

    try {
      const data = await quickAudit(trimmed);
      setResult(data);
    } catch (err) {
      if (err instanceof QuickAuditRateLimitError) {
        setRateLimited(true);
        setError("You've used today's free checks. Sign up to keep going.");
      } else if (err instanceof Error && err.message === "not_a_url") {
        setError("That doesn't look like a web address.");
      } else {
        setError("Couldn't reach that site. Check the URL.");
      }
    } finally {
      setLoading(false);
    }
  };

  let domainLabel = "yourbrand.com";
  if (result) {
    try {
      domainLabel = new URL(result.final_url).hostname.replace(/^www\./, "");
    } catch {
      domainLabel = result.final_url;
    }
  }

  const regions = result ? mapQuickAuditToRegions(result) : undefined;

  return (
    <section id="top" className="pb-12 pt-10 sm:pb-16 sm:pt-12">
      <Container>
        <div className="grid items-start gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6 lg:pt-2">
            <h1 className="font-display text-[42px] font-medium leading-[1.03] tracking-[-0.025em] text-ink sm:text-[56px] lg:text-[64px]">
              Know why AI engines cite your{" "}
              <em className="italic text-accent">competitors</em> instead of you.
            </h1>

            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-ink-2">
              See if ChatGPT, Perplexity and Gemini can read your site, and what&apos;s stopping them from recommending you. Free, 5 seconds, no sign-up.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <Input
                id="hero-url-input"
                type="text"
                required
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Enter your site URL (e.g. linear.app)"
                aria-label="Site URL to X-ray"
                className="h-11 flex-1"
              />
              <Button type="submit" variant="primary" size="lg" disabled={loading} className="shrink-0">
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>X-ray my site</span>
                {!loading && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>

            {error && (
              <p className="mt-2.5 text-[13px] text-error">
                {error}{" "}
                {rateLimited && (
                  <Link href="/signup" className="font-medium underline">
                    Create a free account →
                  </Link>
                )}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-4 text-[13px]">
              <Link href="/workspace" className="font-medium text-ink-2 underline-offset-4 hover:text-ink hover:underline">
                Open Workspace →
              </Link>
            </div>
          </div>

          <div className="min-h-[410px] lg:col-span-6">
            <XRayHero
              regions={regions}
              source={result ? "live" : "illustration"}
              domainLabel={domainLabel}
              readinessScore={result?.readiness_score}
              loading={loading}
            />

            {result && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-3.5 py-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {result.top_issues.slice(0, 3).map((issue) => (
                    <span
                      key={issue.label}
                      title={issue.label}
                      className={`rounded-[6px] border px-2 py-0.5 font-mono text-[11px] ${
                        issue.severity === "bad"
                          ? "border-error/30 bg-error/10 text-error"
                          : "border-warning/30 bg-warning/10 text-warning"
                      }`}
                    >
                      {shortIssueLabel(issue.label, issue.code)}
                      {issue.points_lost > 0 ? ` · −${issue.points_lost}` : ""}
                    </span>
                  ))}
                </div>
                <Link
                  href={
                    signedIn
                      ? `/workspace?url=${encodeURIComponent(result.url || result.final_url)}`
                      : `/signup?url=${encodeURIComponent(result.url || result.final_url)}`
                  }
                  className="inline-flex items-center gap-1 font-mono text-[12px] font-medium text-accent hover:underline"
                >
                  <span>{signedIn ? "Open fixes in workspace" : "Get the full fix list — free"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}
