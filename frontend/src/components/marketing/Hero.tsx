"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Container } from "@/components/layout/Container";
import { mapQuickAuditToRegions, XRayHero } from "@/components/marketing/XRayHero";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getStoredToken, quickAudit, QuickAuditFetchError, QuickAuditRateLimitError } from "@/lib/api";
import type { QuickAuditResponse } from "@/types/aiseo";

const ISSUE_CODE_LABELS: Record<string, string> = {
  crawlers: "AI bots blocked",
  rendering: "Content needs JavaScript",
  schema: "No structured data",
  llms_txt: "No /llms.txt guide",
  content: "Hard for AI to quote",
};

/** Labels for issues where the site has something, just not enough (e.g. some JSON-LD, not all). */
const PARTIAL_LABELS: Record<string, string> = {
  schema: "Structured data incomplete",
  llms_txt: "/llms.txt incomplete",
  content: "Could be easier to quote",
};

function shortIssueLabel(
  label: string,
  code?: string,
  partial = false,
): string {
  if (code && partial && PARTIAL_LABELS[code]) return PARTIAL_LABELS[code];
  if (code && ISSUE_CODE_LABELS[code]) return ISSUE_CODE_LABELS[code];
  const l = label.toLowerCase();
  if (l.includes("llms.txt")) return "No /llms.txt guide";
  if (l.includes("robots") || l.includes("blocked")) return "AI bots blocked";
  if (l.includes("json-ld") || l.includes("schema")) return "No structured data";
  if (/\bjavascript\b|\bjs\b|raw html|js-rendering/.test(l)) return "Content needs JavaScript";
  if (l.includes("answer-first") || l.includes("q&a")) return "Hard for AI to quote";
  return label.split(" ").slice(0, 4).join(" ");
}

/** True when the site has part of this area (so "No …" would be wrong). */
function isPartial(code: string | undefined, result: QuickAuditResponse): boolean {
  if (code === "schema") return result.jsonld_types.length > 0;
  if (code === "llms_txt") return result.has_llms_txt;
  if (code === "content") {
    const area = result.score_breakdown.find((c) => c.category === "content");
    return !!area && area.earned > 0;
  }
  return false;
}

type HeroNotice = {
  text: string;
  /** "finding": the failure says something about the site's AI visibility, not about the visitor's input. */
  tone: "error" | "finding";
  signupCta?: boolean;
};

function hostFromInput(input: string): string {
  try {
    const withScheme = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    return new URL(withScheme).hostname.replace(/^www\./, "") || input;
  } catch {
    return input;
  }
}

function noticeForError(err: unknown, input: string): HeroNotice {
  const site = hostFromInput(input);
  if (err instanceof QuickAuditRateLimitError) {
    return { text: "You've used today's free checks. Sign up to keep going.", tone: "error", signupCta: true };
  }
  if (err instanceof QuickAuditFetchError) {
    const code = err.status ? ` (HTTP ${err.status})` : "";
    switch (err.reason) {
      case "blocked":
        return {
          text: `${site} turned our checker away${code}. Sites that block automated visitors often block ChatGPT, Perplexity and Gemini too, which would keep you out of their answers.`,
          tone: "finding",
        };
      case "timeout":
        return {
          text: `${site} took more than 8 seconds to respond. AI crawlers give up on slow pages quickly too, so this is worth checking.`,
          tone: "finding",
        };
      case "redirects":
        return {
          text: `${site} sent us through too many redirects, so we stopped. AI crawlers stop on long redirect chains too.`,
          tone: "finding",
        };
      case "tls":
        return {
          text: `${site}'s security certificate didn't check out, so we couldn't load it safely. AI crawlers may skip it for the same reason.`,
          tone: "finding",
        };
      case "unreachable":
        return {
          text: `We couldn't connect to ${site}. If it blocks automated visitors, it may be blocking AI crawlers too.`,
          tone: "finding",
        };
      case "dns":
        return { text: `We couldn't find ${site}. Check the spelling of the address.`, tone: "error" };
      case "not_found":
        return { text: `${site} returned "page not found" (404). Try the homepage address instead.`, tone: "error" };
      case "server_error":
        return { text: `${site} returned a server error${code}. Try again in a minute.`, tone: "error" };
    }
  }
  if (err instanceof Error && err.message === "not_a_url") {
    return { text: "That doesn't look like a web address. Try something like linear.app.", tone: "error" };
  }
  if (err instanceof Error && err.message === "not_public") {
    return { text: "That address isn't a public website, so we can't check it.", tone: "error" };
  }
  return { text: "Our checker is having trouble right now. Try again in a minute.", tone: "error" };
}

export function Hero() {
  const [urlInput, setUrlInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<HeroNotice | null>(null);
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
    setNotice(null);
    setResult(null);

    try {
      const data = await quickAudit(trimmed);
      setResult(data);
    } catch (err) {
      setNotice(noticeForError(err, trimmed));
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
                inputMode="url"
                autoComplete="url"
                autoCapitalize="none"
                spellCheck={false}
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

            {notice && (
              <p
                role={notice.tone === "error" ? "alert" : "status"}
                className={`mt-2.5 max-w-lg text-[13px] leading-relaxed ${
                  notice.tone === "finding" ? "text-warning-ink" : "text-error"
                }`}
              >
                {notice.text}{" "}
                {notice.signupCta && (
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
                      className={`rounded-[6px] border px-2 py-0.5 text-[11px] ${
                        issue.severity === "bad"
                          ? "border-error/30 bg-error/10 text-error"
                          : "border-warning/30 bg-warning/10 text-warning"
                      }`}
                    >
                      {shortIssueLabel(issue.label, issue.code, isPartial(issue.code, result))}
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
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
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
