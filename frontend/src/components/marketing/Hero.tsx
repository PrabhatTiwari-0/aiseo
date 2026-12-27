"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { PageChecks } from "@/components/PageChecks";
import { ScoreDial } from "./ScoreDial";
import { Container } from "@/components/layout/Container";
import { fixesFromResult } from "@/lib/findings";
import { getStoredToken, quickAudit, QuickAuditFetchError, QuickAuditRateLimitError } from "@/lib/api";
import type { QuickAuditResponse } from "@/types/aiseo";

const sample = [
  { key: "copy", label: "Use buyer questions as headings", points_lost: 13 },
  { key: "schema", label: "Add structured data", points_lost: 10 },
  { key: "llms", label: "Publish an /llms.txt file", points_lost: 5 },
  { key: "access", label: "Allow AI search crawlers", points_lost: 3 },
];

function AuditSheet({ result, site, signedIn }: {
  result: QuickAuditResponse | null;
  site: string;
  signedIn: boolean;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const fixes = result ? fixesFromResult(result) : sample;
  const score = result?.readiness_score ?? 69;
  const gain = fixes.reduce((sum, fix) => sum + (selected.includes(fix.key) ? fix.points_lost : 0), 0);
  const estimate = Math.min(100, score + gain);
  const flags = result?.page_checks?.filter(row => row.state === "review").length;
  const target = result ? encodeURIComponent(result.url || result.final_url) : "";
  return (
    <section className="audit-sheet" aria-label={result ? "Site check results" : "Interactive sample audit"}>
      <header>
        <h2 className="min-w-0 break-words font-semibold">{result ? site : "kovacrm.com"}</h2>
        <span className="sheet-label shrink-0">{result ? "Site check" : "Sample audit"}</span>
      </header>
      <div className="instrument">
        <ScoreDial score={score} estimate={estimate} />
        <div>
          <p className="sheet-label">{result ? "Current score" : "Example score"}</p>
          <p className="sheet-score">{score}<span> / 100</span></p>
          <output aria-live="polite">
            {gain ? <>Estimated <strong className="whitespace-nowrap">{estimate} / 100</strong></> : "Select fixes to preview"}
          </output>
          {result && flags !== undefined && !!result.page_checks?.length && (
            <a href="#page-checks" className="block pt-3 text-sm font-semibold underline underline-offset-4">
              {flags ? `Review ${flags} ${flags === 1 ? "item" : "items"} ↓` : "View page checks ↓"}
            </a>
          )}
        </div>
      </div>
      {result && (
        <Link className="sheet-link" href={(signedIn ? "/workspace?url=" : "/signup?url=") + target}>
          {signedIn ? "Open the fixes in your workspace" : "Show my fixes for free"} <ArrowRight size={16} aria-hidden />
        </Link>
      )}
      <fieldset className="min-w-0">
        <legend className="sr-only">Estimate how much each fix could improve readiness</legend>
        {fixes.map(fix => (
          <label key={fix.key}>
            <input type="checkbox" checked={selected.includes(fix.key)}
              onChange={e => setSelected(e.target.checked ? [...selected, fix.key] : selected.filter(k => k !== fix.key))} />
            <span className="flex-1">{fix.label}</span>
            <b>+{fix.points_lost}</b>
          </label>
        ))}
      </fieldset>
      <p className="mt-4 text-[13px] leading-relaxed">
        {fixes.length === 0 ? "No point deductions in this check. " : ""}
        {result ? "AI recommendations were not measured. " : ""}
        {gain ? "Only a new audit can confirm these gains." : "Points estimate how much easier the page could be for AI to read."}
      </p>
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
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!result || !sheet.current) return;
    sheet.current.focus({ preventScroll: true });
    if (window.innerWidth < 1024 || sheet.current.getBoundingClientRect().top < 60) {
      sheet.current.scrollIntoView({ block: "start" });
    }
  }, [result]);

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
      const page = new URL(result.final_url);
      domainLabel = page.hostname.replace(/^www\./, "") + (page.pathname === "/" ? "" : page.pathname);
    } catch {
      domainLabel = result.final_url;
    }
  }

  return (
    <>
    <section id="top" className="audit-hero">
      <svg className="optics" viewBox="0 0 900 900" aria-hidden="true">
        {Array.from({length: 50}, (_, i) => (
          <ellipse key={i} cx="450" cy="450" rx="434" ry="238" transform={`rotate(${i * 3.6} 450 450)`} />
        ))}
      </svg>
      <Container>
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div className="min-w-0">
            <p className="eyebrow flex items-center gap-3"><span className="lens-dot" aria-hidden /> Website health check</p>
            <h1>Know what<br /><em>to fix first.</em></h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-ink-2 sm:text-lg">
              Check one page for search, accessibility and AI readiness. Save your results to find broken links across your site and get a step-by-step plan.
            </p>
            <form onSubmit={handleSubmit} className="site-check">
              <label htmlFor="hero-url-input" className="sr-only">
                Website address
              </label>
              <input
                id="hero-url-input"
                type="text"
                inputMode="url"
                autoComplete="url"
                autoCapitalize="none"
                spellCheck={false}
                readOnly={loading}
                required
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setNotice(null);
                }}
                placeholder="Enter a page URL"
                className="h-12 min-w-0 flex-1 rounded-[7px] bg-transparent px-4 text-[16px] text-ink placeholder:text-muted focus:outline-none focus-visible:outline-none"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-[7px] bg-accent px-5 text-[15px] font-semibold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-70"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                <span>{loading ? "Checking…" : "Check my site"}</span>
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

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <span className="text-ink-2">Free page check · No signup required</span>
              <Link href="/workspace?scan=kova-sandbox" className="font-medium text-accent-ink underline-offset-4 hover:underline">
                See an example report →
              </Link>
            </div>
          </div>
          <div ref={sheet} tabIndex={-1} className="min-w-0 scroll-mt-3 rounded-xl" aria-busy={loading}>
            {loading ? (
              <div role="status" className="audit-sheet flex min-h-[340px] flex-col items-center justify-center gap-5">
                <Loader2 className="animate-spin" aria-hidden /> Checking crawler access and page content…
              </div>
            ) : <AuditSheet result={result} site={domainLabel} signedIn={signedIn} />}
          </div>
        </div>
      </Container>
    </section>
    {result && (
      <Container className="pb-12">
        <div id="page-checks" className="scroll-mt-5">
          {result.page_checks?.length ? <PageChecks url={result.final_url} rows={result.page_checks} /> :
            <p role="status">No HTML checks are available for this page.</p>}
        </div>
      </Container>
    )}
    </>
  );
}
