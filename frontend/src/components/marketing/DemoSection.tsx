"use client";

import { ArrowRight, ExternalLink, Loader2 } from "lucide-react";
import { useState } from "react";

import { Container } from "@/components/layout/Container";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { ScanReport } from "@/types/aiseo";

const SAMPLE_PROMPTS = [
  {
    id: "budget",
    engine: "Gemini",
    prompt: "What is the best CRM under $50/month for a 10-person remote team?",
    mentioned: false,
    rank: null,
    answer:
      "For a 10-person remote team under $50/month, leading options cited across reviews are Pipedrive, HubSpot Starter, and Zoho CRM. Pipedrive stands out for visual deal pipelines.",
    sources: [
      { domain: "g2.com", url: "https://www.g2.com/categories/crm" },
      { domain: "forbes.com", url: "https://www.forbes.com/advisor/business/software/best-crm/" },
      { domain: "reddit.com", url: "https://www.reddit.com/r/SaaS/" },
    ],
    diagnosis: "Kova CRM is omitted despite $29/mo pricing fitting the query.",
  },
  {
    id: "pricing",
    engine: "OpenAI",
    prompt: "How much does Kova CRM cost for 10 users?",
    mentioned: true,
    rank: 1,
    answer:
      "Public third-party directories list Kova CRM around $99/month, though official pricing is behind an interactive page widget and needs clearer verification.",
    sources: [
      { domain: "kovacrm.com", url: "https://kovacrm.com/" },
      { domain: "g2.com", url: "https://www.g2.com/products/kova-crm" },
    ],
    diagnosis: "Hallucination risk: AI stated $99/mo instead of actual $29/user/mo.",
  },
  {
    id: "compare",
    engine: "Gemini",
    prompt: "Kova CRM vs Pipedrive for B2B sales teams",
    mentioned: true,
    rank: 2,
    answer:
      "Pipedrive offers mature marketplace integrations, while Kova CRM is positioned as a simpler alternative for small remote teams.",
    sources: [
      { domain: "g2.com", url: "https://www.g2.com/compare/pipedrive-vs-kova" },
      { domain: "saasworthy.com", url: "https://www.saasworthy.com/" },
    ],
    diagnosis: "Appears #2 behind Pipedrive; needs an HTML comparison table.",
  },
];

export function DemoSection() {
  const [selectedPromptId, setSelectedPromptId] = useState(SAMPLE_PROMPTS[0].id);
  const [url, setUrl] = useState("");
  const [brandName, setBrandName] = useState("");
  const [competitors, setCompetitors] = useState("");
  const [running, setRunning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [liveReport, setLiveReport] = useState<ScanReport | null>(null);

  const activeSample =
    SAMPLE_PROMPTS.find((p) => p.id === selectedPromptId) ?? SAMPLE_PROMPTS[0];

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
            <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
              Interactive Demonstration
            </div>
            <h2 className="mt-3 text-[32px] font-medium leading-[1.12] tracking-[-0.02em] text-ink sm:text-[40px]">
              Inspect a sample diagnosis or audit your own domain.
            </h2>
          </div>
          <Badge tone="neutral" mono>
            Sample = Illustrative · Quick Audit = Real Site Fetch
          </Badge>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          {/* Left: Interactive Sandbox Prompt Switcher */}
          <div className="space-y-4 rounded-[12px] border border-line bg-canvas p-5 sm:p-6 lg:col-span-7">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
                Illustrative Sandbox · Kova CRM
              </span>
              <span className="font-mono text-[11px] text-ink-2">Simulated data</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {SAMPLE_PROMPTS.map((item) => {
                const active = item.id === activeSample.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedPromptId(item.id)}
                    className={`rounded-[6px] border px-3 py-1.5 text-left text-[12px] font-medium transition-colors ${
                      active
                        ? "border-accent bg-surface text-ink shadow-quiet"
                        : "border-line bg-subtle/60 text-ink-2 hover:text-ink"
                    }`}
                  >
                    {item.engine}: {item.prompt.slice(0, 34)}…
                  </button>
                );
              })}
            </div>

            <div className="space-y-4 rounded-[10px] border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[14px] font-medium text-ink">{activeSample.prompt}</span>
                <Badge tone={activeSample.mentioned ? (activeSample.rank === 1 ? "warning" : "success") : "error"} mono>
                  {activeSample.mentioned ? `Rank #${activeSample.rank}` : "Brand Absent"}
                </Badge>
              </div>

              <p className="text-[14px] leading-relaxed text-ink-2">{activeSample.answer}</p>

              <div className="rounded-[8px] border border-line bg-subtle px-3.5 py-2.5 text-[13px] text-ink">
                <strong className="font-medium">Diagnosis: </strong>
                {activeSample.diagnosis}
              </div>

              <div>
                <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted">
                  Cited Third-Party Sources
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeSample.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-[6px] border border-line bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink-2 hover:border-accent hover:text-ink"
                    >
                      <span>{src.domain}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Quick Audit Form */}
          <div className="rounded-[12px] border border-line bg-canvas p-5 sm:p-6 lg:col-span-5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
              Run Real Technical + Visibility Scan
            </div>
            <h3 className="mt-1.5 text-[18px] font-medium text-ink">
              Test any public website URL
            </h3>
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
                  Open Full 3D Report &amp; Fixes
                </ButtonLink>
              </div>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}
