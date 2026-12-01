"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { useState } from "react";

import { Container } from "@/components/layout/Container";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { ScanReport } from "@/types/aiseo";

const AUDIT_STEPS = [
  {
    title: "Reads your site like an AI crawler",
    body: "Fetches your robots.txt, raw HTML, structured data and /llms.txt, and scores how readable your site is for AI.",
  },
  {
    title: "Asks AI engines your buyers' questions",
    body: "Generates buyer-style questions for your category and records which brands each engine recommends, and why.",
  },
  {
    title: "Turns the gaps into an action plan",
    body: "Orders fixes by impact and generates the code to ship, from your own page content.",
  },
];

export function DemoSection() {
  const [url, setUrl] = useState("");
  const [brandName, setBrandName] = useState("");
  const [competitors, setCompetitors] = useState("");
  const [running, setRunning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [liveReport, setLiveReport] = useState<ScanReport | null>(null);


  const handleQuickAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || !brandName.trim() || running) return;
    setRunning(true);
    setScanError(null);
    setLiveReport(null);

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url.trim(),
          brand_name: brandName.trim(),
          industry: "",
          competitors: competitors
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          prompts: [],
          engines: ["gemini"],
          allow_demo_fallback: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Audit request failed");
      setLiveReport(data as ScanReport);
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : "Could not reach backend API. Ensure FastAPI is running on port 8000.",
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <section id="demo" className="border-t border-line bg-surface py-20 sm:py-24">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="font-display text-[34px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[42px]">
              Try it on your own site.
            </h2>
          </div>
          <p className="max-w-md text-[14px] text-ink-2">
            Enter a public URL and brand name. The site checks are always real; AI answers use your configured
            engines.
          </p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          {/* Left: what an audit does */}
          <div className="rounded-[12px] border border-line bg-canvas p-5 sm:p-6 lg:col-span-7">
            <h3 className="text-[18px] font-medium text-ink">What happens when you run an audit</h3>
            <ol className="mt-4 space-y-4">
              {AUDIT_STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line bg-surface font-mono text-[11px] text-accent">
                    {i + 1}
                  </span>
                  <div>
                    <div className="text-[14px] font-medium text-ink">{step.title}</div>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-ink-2">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-6 border-t border-line pt-4 text-[13px] text-ink-2">
              Want to see a finished report first?{" "}
              <a href="/workspace?scan=kova-sandbox" className="font-medium text-accent hover:underline">
                View an example report
              </a>
            </p>
          </div>

          {/* Right: Live Quick Audit Form */}
          <div className="rounded-[12px] border border-line bg-canvas p-5 sm:p-6 lg:col-span-5">
            <h3 className="text-[18px] font-medium text-ink">Run a quick audit</h3>
            <p className="mt-1 text-[13px] text-ink-2">
              Fetches live <code className="font-mono text-[12px]">robots.txt</code>, HTML, and JSON-LD from your site. Uses Gemini Search if configured on the server, or clearly labeled Demo Mode otherwise.
            </p>

            <form onSubmit={handleQuickAudit} className="mt-4 space-y-3">
              <div>
                <label htmlFor="demo-url" className="mb-1 block text-[12px] font-medium text-ink-2">
                  Website URL
                </label>
                <Input
                  id="demo-url"
                  type="text"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://linear.app"
                />
              </div>
              <div>
                <label htmlFor="demo-brand" className="mb-1 block text-[12px] font-medium text-ink-2">
                  Brand Name
                </label>
                <Input
                  id="demo-brand"
                  type="text"
                  required
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="Linear"
                />
              </div>
              <div>
                <label htmlFor="demo-comp" className="mb-1 block text-[12px] font-medium text-ink-2">
                  Competitors (comma-separated, optional)
                </label>
                <Input
                  id="demo-comp"
                  type="text"
                  value={competitors}
                  onChange={(e) => setCompetitors(e.target.value)}
                  placeholder="Jira, Asana"
                />
              </div>

              <Button type="submit" disabled={running} className="w-full" size="md">
                {running ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Auditing site &amp; probing...</span>
                  </>
                ) : (
                  <>
                    <span>Run Audit Now</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>

            {scanError && (
              <div className="mt-3 rounded-[8px] border border-error/30 bg-error/10 p-3 text-[12px] text-error">
                {scanError}
              </div>
            )}

            {liveReport && (
              <div className="mt-4 space-y-3 rounded-[10px] border border-line bg-surface p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-ink">{liveReport.brand_name}</span>
                  <Badge tone={liveReport.visibility.mode === "demo" ? "neutral" : "success"} mono>
                    {liveReport.visibility.mode === "demo" ? "Demo Visibility" : "Live Grounded"}
                  </Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center font-mono">
                  <div className="rounded-[6px] border border-line bg-canvas p-2">
                    <div className="text-[10px] text-muted">OVERALL</div>
                    <div className="text-[15px] font-semibold text-ink">{liveReport.overall_score}</div>
                  </div>
                  <div className="rounded-[6px] border border-line bg-canvas p-2">
                    <div className="text-[10px] text-muted">TECH</div>
                    <div className="text-[15px] font-semibold text-ink">
                      {liveReport.technical_audit.readiness_score}
                    </div>
                  </div>
                  <div className="rounded-[6px] border border-line bg-canvas p-2">
                    <div className="text-[10px] text-muted">VISIBILITY</div>
                    <div className="text-[15px] font-semibold text-accent">
                      {liveReport.visibility.visibility_score}
                    </div>
                  </div>
                </div>
                <ButtonLink
                  href={`/workspace?scan=${encodeURIComponent(liveReport.id)}`}
                  variant="secondary"
                  size="sm"
                  className="w-full"
                >
                  Open the full report
                </ButtonLink>
              </div>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}
