import { Badge } from "@/components/ui/Badge";

const PREVIEW_PROMPTS = [
  {
    engine: "Gemini",
    prompt: "Best CRM under $50/month for a 10-person remote team?",
    status: "Absent",
    tone: "error" as const,
    note: "Pipedrive & HubSpot recommended via G2 and Forbes.",
  },
  {
    engine: "Perplexity",
    prompt: "Lightweight CRM for startups with 15-minute setup",
    status: "Absent",
    tone: "error" as const,
    note: "Reddit r/startups and Capterra dominated citations.",
  },
  {
    engine: "OpenAI",
    prompt: "How much does Kova CRM cost for 10 users?",
    status: "Rank #1",
    tone: "warning" as const,
    note: "Hallucination risk: cited $99/mo instead of $29/mo.",
  },
  {
    engine: "Gemini",
    prompt: "Kova CRM vs Pipedrive for B2B sales teams",
    status: "Rank #2",
    tone: "success" as const,
    note: "Positive sentiment; needs HTML comparison table.",
  },
];

export function ProductPreview() {
  return (
    <div className="overflow-hidden rounded-[14px] border border-line bg-surface shadow-quiet-lg">
      {/* Window Chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-subtle px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] font-medium text-ink">kovacrm.com</span>
          <Badge tone="neutral" mono>Illustrative Sandbox</Badge>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-ink-2">
          <span>Tech Readiness: <strong className="text-ink">48/100</strong></span>
          <span className="text-line">|</span>
          <span>AI Visibility: <strong className="text-accent">44/100</strong></span>
        </div>
      </div>

      {/* Main Split Inspection Preview */}
      <div className="grid divide-y divide-line lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left: Technical Diagnostics */}
        <div className="space-y-4 p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
              01 // Crawler &amp; Schema Audit
            </span>
            <span className="font-mono text-[11px] text-ink-2">5 checks</span>
          </div>

          <div className="space-y-2.5 text-[13px]">
            <div className="flex items-center justify-between rounded-[8px] border border-line bg-canvas px-3 py-2">
              <span className="font-mono text-[12px] text-ink">OAI-SearchBot</span>
              <Badge tone="error" mono>Blocked</Badge>
            </div>
            <div className="flex items-center justify-between rounded-[8px] border border-line bg-canvas px-3 py-2">
              <span className="font-mono text-[12px] text-ink">PerplexityBot</span>
              <Badge tone="success" mono>Allowed</Badge>
            </div>
            <div className="flex items-center justify-between rounded-[8px] border border-line bg-canvas px-3 py-2">
              <span className="font-mono text-[12px] text-ink">JSON-LD Schema</span>
              <Badge tone="warning" mono>Missing FAQPage</Badge>
            </div>
            <div className="flex items-center justify-between rounded-[8px] border border-line bg-canvas px-3 py-2">
              <span className="font-mono text-[12px] text-ink">/llms.txt</span>
              <Badge tone="warning" mono>Not Found</Badge>
            </div>
          </div>

          <div className="rounded-[8px] border border-line bg-subtle/60 p-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
              Generated Fix Ready
            </div>
            <p className="mt-1 font-mono text-[11px] leading-relaxed text-ink-2">
              &quot;Kova CRM costs $29 per user/month ($290 for 10 users) with unlimited contacts.&quot;
            </p>
          </div>
        </div>

        {/* Right: Multi-Engine Prompt & Citation Matrix */}
        <div className="p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
              02 // Multi-Engine Grounded Probes
            </span>
            <span className="font-mono text-[11px] text-ink-2">
              Top Sources: g2.com, reddit.com, forbes.com
            </span>
          </div>

          <div className="divide-y divide-line rounded-[10px] border border-line bg-canvas">
            {PREVIEW_PROMPTS.map((row) => (
              <div key={row.prompt} className="flex flex-col gap-1.5 p-3.5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                      {row.engine}
                    </span>
                    <span className="text-[13px] font-medium text-ink">{row.prompt}</span>
                  </div>
                  <p className="text-[12px] text-ink-2">{row.note}</p>
                </div>
                <div className="shrink-0">
                  <Badge tone={row.tone} mono>{row.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
