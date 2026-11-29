import { Container } from "@/components/layout/Container";
import { Accordion, type AccordionItem } from "@/components/ui/Accordion";

const FAQ_ITEMS: AccordionItem[] = [
  {
    id: "llms-txt",
    question: "Does publishing /llms.txt alone make AI models recommend my brand?",
    answer:
      "No. /llms.txt is a helpful Markdown manifest (scored at 15% of AISEO's Technical Readiness), especially for docs and AI agents, but major answer engines still rely heavily on server-rendered HTML, JSON-LD entity clarity, and third-party citations like G2, Reddit, and industry listicles. AISEO addresses all four pillars together.",
  },
  {
    id: "grounded-search",
    question: "Why does AISEO probe models with live search grounding enabled?",
    answer:
      "Querying a raw LLM without web search only tests stale pre-training weights. Modern buyer discovery happens in search-backed answer engines (Gemini with Google Search, Perplexity Sonar, ChatGPT Search). AISEO enables grounding/web search tools so you see live brand rankings and exact cited URLs.",
  },
  {
    id: "js-diff",
    question: "Why do you check raw HTML vs. headless rendered DOM?",
    answer:
      "Many AI fetchers do not wait for heavy client-side JavaScript bundles or interactive pricing tabs. AISEO's technical auditor checks raw HTTP HTML first and optionally compares it against a headless Chrome DOM dump to measure the exact percentage of copy or pricing hidden from AI crawlers.",
  },
  {
    id: "api-keys",
    question: "Can I test the platform without configuring paid LLM API keys?",
    answer:
      "Yes. Deterministic technical audits (robots.txt, SSR HTML, JSON-LD, /llms.txt, Answer-First scoring, and /llms.txt/JSON-LD generation) run with zero LLM API keys, and AI visibility probing includes a clearly labeled Demo Mode until you supply your Gemini, Perplexity, or OpenAI key.",
  },
];

export function FAQSection() {
  return (
    <section id="faq" className="border-t border-line bg-surface py-20 sm:py-24">
      <Container>
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="font-mono text-[11px] uppercase tracking-wider text-accent">
              FAQ
            </div>
            <h2 className="mt-3 text-[32px] font-medium leading-[1.12] tracking-[-0.02em] text-ink">
              Technical clarity, no hype.
            </h2>
            <p className="mt-3 text-[15px] text-ink-2">
              How AISEO handles search grounding, crawler diagnostics, and local/API execution.
            </p>
          </div>

          <div className="lg:col-span-8">
            <Accordion items={FAQ_ITEMS} />
          </div>
        </div>
      </Container>
    </section>
  );
}
