import { Container } from "@/components/layout/Container";
import { Badge } from "@/components/ui/Badge";

export function FeaturesSection() {
  return (
    <section id="capabilities" className="border-t border-line py-20 sm:py-24">
      <Container className="space-y-16">
        <div className="max-w-2xl">
          <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
            Core Capabilities
          </div>
          <h2 className="mt-3 text-[32px] font-medium leading-[1.12] tracking-[-0.02em] text-ink sm:text-[40px]">
            Engineered for technical SEOs, founders, and GEO agencies.
          </h2>
        </div>

        {/* Showcase 1: Large split feature — Multi-Engine Citation Graph */}
        <div className="grid gap-8 rounded-[14px] border border-line bg-surface p-6 sm:p-10 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-5">
            <Badge tone="neutral" mono>01 · Multi-Engine &amp; 3D Constellation</Badge>
            <h3 className="text-[24px] font-medium leading-tight text-ink">
              See which publishers actually drive AI recommendations.
            </h3>
            <p className="text-[15px] leading-relaxed text-ink-2">
              Instead of guessing why a competitor wins, AISEO maps every buyer prompt across Gemini, Perplexity, and ChatGPT Search to the exact G2 categories, Reddit threads, and editorial listicles cited in their answers.
            </p>
            <ul className="space-y-2 pt-2 text-[13px] text-ink">
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                3D force-directed graph with instant 2D accessible table toggle
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                Share-of-voice ranking and pricing hallucination detection
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                24-hour prompt cache to avoid duplicate grounded search fees
              </li>
            </ul>
          </div>

          <div className="rounded-[10px] border border-line bg-canvas p-5 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between font-mono text-[11px] text-ink-2">
              <span>ENGINE PARITY SNAPSHOT</span>
              <span>3 ENGINES PROBED</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { name: "Gemini", score: "43/100", rate: "50% mentions", model: "gemini-2.5-flash" },
                { name: "Perplexity", score: "0/100", rate: "0% mentions", model: "sonar" },
                { name: "OpenAI", score: "100/100", rate: "100% mentions", model: "gpt-4o-mini" },
              ].map((eng) => (
                <div key={eng.name} className="rounded-[8px] border border-line bg-surface p-3.5">
                  <div className="font-mono text-[11px] uppercase text-muted">{eng.name}</div>
                  <div className="mt-2 font-mono text-[20px] font-semibold tabular-nums text-ink">
                    {eng.score}
                  </div>
                  <div className="mt-0.5 text-[12px] text-ink-2">{eng.rate}</div>
                  <div className="mt-2 truncate font-mono text-[10px] text-muted">{eng.model}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-[8px] border border-line bg-surface p-3.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
                Top Citation Domains Discovered
              </div>
              <div className="mt-2 flex flex-wrap gap-2 font-mono text-[12px]">
                <span className="rounded-[6px] border border-line bg-subtle px-2.5 py-1 text-ink">
                  g2.com · 3 citations
                </span>
                <span className="rounded-[6px] border border-line bg-subtle px-2.5 py-1 text-ink">
                  reddit.com · 2 citations
                </span>
                <span className="rounded-[6px] border border-line bg-subtle px-2.5 py-1 text-ink">
                  forbes.com · 1 citation
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Showcase 2: Reverse split — 5-Layer Site X-Ray & JS-vs-HTML Diff */}
        <div className="grid gap-8 rounded-[14px] border border-line bg-surface p-6 sm:p-10 lg:grid-cols-12 lg:items-center">
          <div className="order-2 rounded-[10px] border border-line bg-canvas p-5 lg:order-1 lg:col-span-6">
            <div className="mb-3 font-mono text-[11px] uppercase tracking-wider text-muted">
              5-Layer Crawler X-Ray
            </div>
            <div className="space-y-2 font-mono text-[12px]">
              {[
                { code: "01 // GATEKEEPER", label: "robots.txt AI Bot Policies", status: "2 blocked", tone: "text-error" },
                { code: "02 // RENDERING", label: "Raw SSR HTML vs JS DOM Diff", status: "410w SSR", tone: "text-success" },
                { code: "03 // ENTITIES", label: "JSON-LD Knowledge Graph", status: "Missing FAQPage", tone: "text-warning" },
                { code: "04 // MANIFEST", label: "/llms.txt Root Index", status: "Not Found", tone: "text-warning" },
                { code: "05 // RAG BLOCKS", label: "Answer-First Q&A Structure", status: "17% Q-H2s", tone: "text-warning" },
              ].map((layer) => (
                <div
                  key={layer.code}
                  className="flex items-center justify-between gap-3 rounded-[8px] border border-line bg-surface px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] text-muted">{layer.code}</div>
                    <div className="truncate font-sans text-[13px] font-medium text-ink">
                      {layer.label}
                    </div>
                  </div>
                  <span className={`shrink-0 text-[11px] font-semibold ${layer.tone}`}>
                    {layer.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="order-1 space-y-4 lg:order-2 lg:col-span-6">
            <Badge tone="neutral" mono>02 · Deterministic Technical Audit</Badge>
            <h3 className="text-[24px] font-medium leading-tight text-ink">
              Verify what AI crawlers actually receive before blaming the model.
            </h3>
            <p className="text-[15px] leading-relaxed text-ink-2">
              Zero LLM tokens required. AISEO inspects <code className="font-mono text-[13px] text-ink">robots.txt</code> precedence, detects client-side SPA shells, diffs rendered headless Chrome DOM against raw HTML, and audits JSON-LD <code className="font-mono text-[13px] text-ink">@graph</code> entities in seconds.
            </p>
          </div>
        </div>

        {/* Supporting Capabilities Row (2 varied editorial blocks) */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-[12px] border border-line bg-surface p-6 sm:p-8">
            <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
              03 · Fix Studio
            </div>
            <h3 className="mt-2 text-[20px] font-medium text-ink">
              Ready-to-ship /llms.txt, JSON-LD &amp; Answer-First diffs
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
              Generates valid <code className="font-mono text-[12px] text-ink">Organization</code>,{" "}
              <code className="font-mono text-[12px] text-ink">SoftwareApplication</code>, and{" "}
              <code className="font-mono text-[12px] text-ink">FAQPage</code> schemas alongside side-by-side copy rewrites that convert vague hero slogans into quotable factual answers.
            </p>
          </div>

          <div className="rounded-[12px] border border-line bg-surface p-6 sm:p-8">
            <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
              04 · Agency Pipeline
            </div>
            <h3 className="mt-2 text-[20px] font-medium text-ink">
              Citation Outreach CRM &amp; branded PDF Gap Reports
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
              Discovered publisher URLs flow straight into an outreach board (<code className="font-mono text-[12px] text-ink">discovered → pitched → featured</code>), paired with one-click PDF and Markdown exports for client sprints.
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
