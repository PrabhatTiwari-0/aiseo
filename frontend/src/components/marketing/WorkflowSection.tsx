import { Container } from "@/components/layout/Container";
import { DynamicScrollWorkflowScene } from "@/components/three/DynamicScenes";

const STEPS = [
  {
    step: "01",
    title: "Audit Technical AI-Readiness",
    userDoes: "Enter your domain, brand name, and competitors.",
    systemDoes:
      "Inspects robots.txt for OAI-SearchBot/PerplexityBot/ClaudeBot, validates JSON-LD & /llms.txt, and optionally runs a headless Chrome JS-vs-HTML diff.",
    result: "A 0–100 Readiness Score with exact crawler and rendering blockers.",
  },
  {
    step: "02",
    title: "Probe Grounded AI Engines",
    userDoes: "Supply 3–10 buyer-intent prompts or use auto-generated category questions.",
    systemDoes:
      "Queries Gemini Search Grounding, Perplexity Sonar, and OpenAI Web Search concurrently (with 24h prompt caching to control API spend).",
    result: "Share-of-voice rankings, hallucination alerts, and every cited third-party URL.",
  },
  {
    step: "03",
    title: "Deploy Fixes & Seed Citations",
    userDoes: "Review generated code artifacts and pitch targets in Fix Studio & Outreach CRM.",
    systemDoes:
      "Produces /llms.txt, Organization/SoftwareApplication/FAQPage JSON-LD, Answer-First H2 rewrites, and a branded PDF Gap Report.",
    result: "Concrete on-site and off-site changes you can ship in days, not quarters.",
  },
];

export function WorkflowSection() {
  return (
    <section id="how-it-works" className="border-t border-line bg-surface py-20 sm:py-24">
      <Container>
        <div className="grid items-end gap-8 lg:grid-cols-12">
          <div className="max-w-2xl lg:col-span-7">
            <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
              How It Works
            </div>
            <h2 className="mt-3 text-[32px] font-medium leading-[1.12] tracking-[-0.02em] text-ink sm:text-[40px]">
              From diagnostic scan to deployable fixes in one workflow.
            </h2>
          </div>

          <div className="hidden md:block lg:col-span-5">
            <DynamicScrollWorkflowScene triggerSelector="#how-it-works" />
          </div>
        </div>

        <div className="mt-12 divide-y divide-line border-y border-line">
          {STEPS.map((item) => (
            <div key={item.step} className="grid gap-6 py-8 lg:grid-cols-12 lg:items-start">
              <div className="flex items-baseline gap-4 lg:col-span-4">
                <span className="font-mono text-[13px] font-semibold text-accent">{item.step}</span>
                <h3 className="text-[20px] font-medium text-ink">{item.title}</h3>
              </div>

              <div className="grid gap-5 sm:grid-cols-3 lg:col-span-8">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
                    Input
                  </div>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{item.userDoes}</p>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
                    Engine
                  </div>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{item.systemDoes}</p>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
                    Output
                  </div>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-ink">{item.result}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
