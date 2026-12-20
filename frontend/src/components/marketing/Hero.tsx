"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Container } from "@/components/layout/Container";
import { NightMarketHero } from "@/components/three/NightMarketHero";
import { exampleFindings, findingsFromResult, fixesFromResult } from "@/lib/findings";
import { getStoredToken, quickAudit, QuickAuditFetchError, QuickAuditRateLimitError } from "@/lib/api";
import type { QuickAuditResponse } from "@/types/aiseo";

/** Plain-language verdict for a readiness score, so visitors know whether the number is good. */
function verdictFor(score: number, site: string): { title: string; tone: "good" | "ok" | "bad" } {
  if (score >= 80) return { title: `AI can read ${site} well`, tone: "good" };
  if (score >= 60) return { title: `AI can read ${site}, with gaps`, tone: "ok" };
  if (score >= 40) return { title: `AI struggles to read ${site}`, tone: "bad" };
  return { title: `AI can barely read ${site}`, tone: "bad" };
}

const VERDICT_TONE = {
  good: { score: "text-success-ink", ring: "border-success/30", dot: "bg-success" },
  ok: { score: "text-warning-ink", ring: "border-warning/40", dot: "bg-warning" },
  bad: { score: "text-ink-2", ring: "border-line", dot: "border border-muted" },
} as const;

function FreeCheckVerdict({
  result,
  site,
  signedIn,
}: {
  result: QuickAuditResponse;
  site: string;
  signedIn: boolean;
}) {
  const score = result.readiness_score;
  const verdict = verdictFor(score, site);
  const tone = VERDICT_TONE[verdict.tone];
  const issues = fixesFromResult(result);
  const gain = issues.reduce((sum, i) => sum + i.points_lost, 0);
  const target = result.url || result.final_url;
  const href = signedIn
    ? `/workspace?url=${encodeURIComponent(target)}`
    : `/signup?url=${encodeURIComponent(target)}`;

  return (
    <section
      aria-live="polite"
      aria-label={`Result for ${site}`}
      className={`glass mt-5 max-w-xl rounded-[16px] p-4 sm:p-5`}
    >
      <div className="flex items-start gap-4">
        <div className="shrink-0 text-center">
          <div className={`font-display text-[46px] font-medium leading-none tracking-[-0.04em] tabular-nums ${tone.score}`}>{score}</div>
          <div className="mt-1 text-[11px] text-muted">out of 100</div>
        </div>
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold leading-snug text-ink [text-wrap:balance]">{verdict.title}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-2">
            {issues.length === 0
              ? "Nothing major to fix. AI bots can get in, read your pages and find your key facts."
              : `${issues.length} ${issues.length === 1 ? "thing" : "things"} to fix, worth up to +${gain} points.`}
          </p>
        </div>
      </div>

      {issues.length > 0 && (
        <ul className="mt-4 divide-y divide-line/70 border-y border-line/70">
          {issues.map((issue) => (
            <li key={issue.key} className="flex items-center justify-between gap-3 py-2 text-[13px]">
              <span className="flex min-w-0 items-center gap-2 text-ink">
                <span
                  aria-hidden
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${issue.severity === "bad" ? "border border-muted" : "bg-warning"}`}
                />
                <span className="truncate" title={issue.label}>
                  {issue.label}
                </span>
              </span>
              <span className="shrink-0 font-medium tabular-nums text-success-ink">+{issue.points_lost}</span>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-[12px] leading-relaxed text-ink-2">
        This checks whether AI can <em>read</em> your site. Whether ChatGPT, Perplexity and Gemini actually{" "}
        <em>recommend</em> you is in the full report.
      </p>
      <Link
        href={href}
        className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] bg-accent px-4 text-[14px] font-semibold text-accent-fg transition-colors hover:bg-accent-hover"
      >
        <span>{signedIn ? "Open the fixes in your workspace" : "Get the fixes and AI answers — free"}</span>
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </section>
  );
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
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const apply = () => setWide(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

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

  const findings = result ? findingsFromResult(result) : exampleFindings();
  const siteLabel = result ? domainLabel : "yourbrand.com · example";

  return (
    <section id="top" className="night-lane relative isolate overflow-hidden">
      <Container>
        <div className="grid items-center gap-2 pb-14 pt-4 sm:pb-20 lg:min-h-[calc(100svh-56px)] lg:grid-cols-12 lg:gap-6 lg:pb-16 lg:pt-6">
          <div className="relative z-10 lg:col-span-5 lg:pointer-events-auto">
            <h1 className="font-display text-[34px] font-medium leading-[1.08] tracking-[-0.035em] text-ink sm:text-[46px] lg:text-[52px]">
              Know why AI engines cite your <span className="text-success-ink">competitors</span> instead of you.
            </h1>

            <p className="mt-5 max-w-md text-[16px] leading-relaxed text-ink-2">
              See if ChatGPT, Perplexity and Gemini can read your site, and what&apos;s stopping them from recommending you. Free, 5 seconds, no sign-up.
            </p>

            <form
              onSubmit={handleSubmit}
              className="glass relative mt-7 flex max-w-xl flex-col gap-2 rounded-[18px] p-2 transition-shadow focus-within:shadow-[0_0_0_2px_var(--ai),0_30px_80px_-30px_rgb(0_0_0/0.75)] sm:flex-row"
            >
              <span aria-hidden className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-warning/80 to-transparent" />
              <label htmlFor="hero-url-input" className="sr-only">
                Site URL to X-ray
              </label>
              <input
                id="hero-url-input"
                type="text"
                inputMode="url"
                autoComplete="url"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="yourbusiness.com"
                className="h-12 min-w-0 flex-1 rounded-[12px] bg-transparent px-4 text-[16px] text-ink placeholder:text-muted focus:outline-none focus-visible:outline-none"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-[12px] bg-accent px-5 text-[15px] font-semibold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-70"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                <span>{loading ? "Reading your site…" : "X-ray my site"}</span>
                {!loading && <ArrowRight className="h-4 w-4" aria-hidden />}
              </button>
            </form>

            {notice && (
              <p
                role={notice.tone === "error" ? "alert" : "status"}
                className={`mt-3 max-w-lg text-[13px] leading-relaxed ${
                  notice.tone === "finding" ? "text-warning-ink" : "text-error-ink"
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

            {result && <FreeCheckVerdict result={result} site={domainLabel} signedIn={signedIn} />}

            <div className="mt-5 flex flex-wrap items-center gap-4 text-[13px]">
              <Link href="/workspace?scan=kova-sandbox" className="font-medium text-ink-2 underline-offset-4 hover:text-ink hover:underline">
                See an example report →
              </Link>
            </div>
          </div>

          <div className="hero-scene hero-drift pointer-events-none relative order-first -mx-5 h-[300px] sm:mx-0 sm:h-[420px] lg:absolute lg:inset-0 lg:mx-0 lg:h-auto">
            <NightMarketHero
              findings={findings}
              phase={loading ? "scanning" : result ? "result" : "example"}
              showLabels={wide}
              wide={wide}
              siteLabel={siteLabel}
              label={
                result
                  ? `Lens reading ${domainLabel}: ${findings.map((f) => f.label).join("; ")}`
                  : "Example: Lens reading a sample site and marking what AI can and can't read"
              }
            />
          </div>
        </div>
      </Container>
    </section>
  );
}
