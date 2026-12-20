import { Container } from "@/components/layout/Container";
import { Accordion, type AccordionItem } from "@/components/ui/Accordion";

const FAQ_ITEMS: AccordionItem[] = [
  {
    id: "llms-txt",
    question: "Is /llms.txt alone enough?",
    answer:
      "No. /llms.txt is 5% of Readiness. AI engines also rely on server-rendered HTML, JSON-LD, and third-party citations like G2 and Reddit.",
  },
  {
    id: "grounded-search",
    question: "Why probe with live search grounding?",
    answer:
      "Buyer engines search the live web. OpticGEO enables grounding across Gemini, Perplexity, and OpenAI Search to capture current rankings and citations.",
  },
  {
    id: "js-diff",
    question: "Why compare raw HTML vs. rendered DOM?",
    answer:
      "Many AI fetchers skip client-side JavaScript. OpticGEO checks raw HTML first and optionally diffs headless Chrome to spot hidden pricing or copy.",
  },
  {
    id: "api-keys",
    question: "Can I test without API keys?",
    answer:
      "Yes. Site readiness audits and copy-paste fix generators require zero API keys, and simulated answers preview how checks work until you connect Gemini, Perplexity, or OpenAI.",
  },
  {
    id: "seo-aeo-geo",
    question: "What is the difference between SEO, AEO, and GEO?",
    answer:
      "SEO focuses on ranking links on search result pages. AEO targets featured answer boxes. GEO makes sure AI assistants like ChatGPT Search, Perplexity, and Gemini can read your pages, cite your facts, and recommend your brand in buyer shortlists.",
  },
  {
    id: "engines-supported",
    question: "Which AI engines do you check?",
    answer:
      "OpticGEO probes Google Gemini, Perplexity, and OpenAI Search today using live grounded web retrieval when configured.",
  },
  {
    id: "vs-monitors",
    question: "How is this different from prompt-monitoring tools?",
    answer:
      "Most GEO tools stop at tracking prompts. OpticGEO diagnoses the technical blockers hiding your product (blocked AI crawlers, JavaScript-only pricing, missing schema or /llms.txt), generates the fix code, and lets you verify improvements live.",
  },
  {
    id: "guarantee",
    question: "Do you guarantee I will be recommended?",
    answer:
      "No tool can guarantee third-party model outputs. OpticGEO gives you exact visibility baselines, removes technical crawler blockers, and identifies which trusted third-party sources AI engines actually cite.",
  },
];

export function FAQSection() {
  return (
    <section id="faq" data-scene className="relative border-t border-line/60 py-20 sm:py-24">
      <Container>
        <div className="grid gap-8 lg:grid-cols-12">
          <div data-reveal="focus" className="lg:col-span-4">
            <h2 className="font-display text-[32px] font-medium leading-[1.1] tracking-[-0.02em] text-ink">
              FAQ
            </h2>
          </div>

          <div data-reveal="rise" className="lg:col-span-8">
            <Accordion items={FAQ_ITEMS} />
          </div>
        </div>
      </Container>
    </section>
  );
}
