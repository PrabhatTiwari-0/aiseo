import { Container } from "@/components/layout/Container";
import { Accordion, type AccordionItem } from "@/components/ui/Accordion";

const FAQ_ITEMS: AccordionItem[] = [
  {
    id: "scope",
    question: "Does one check cover the entire website?",
    answer: "The free check reviews the URL you enter and site-wide crawler rules. Check other pages separately. The 12 page checks inspect HTML, so you’ll still want to test on real devices and with assistive technology.",
  },
  {
    id: "llms-txt",
    question: "Is /llms.txt alone enough?",
    answer:
      "No. /llms.txt is 5% of Readiness. AI engines also rely on server-rendered HTML, JSON-LD, and third-party citations like G2 and Reddit.",
  },
  {
    id: "grounded-search",
    question: "Do you check what AI says today?",
    answer:
      "With a connected engine, we run buyer questions and show the answers and sources returned. Without one, you can still audit your site and explore labeled samples.",
  },
  {
    id: "js-diff",
    question: "Why would AI miss things I can see on my site?",
    answer:
      "Many AI tools don't run your page's scripts. If prices or descriptions only appear after scripts load, some crawlers may miss them.",
  },
  {
    id: "api-keys",
    question: "Do I need any technical setup?",
    answer:
      "No. If live AI answers aren't available on your plan yet, you see clearly labelled simulated answers, never made-up results. Growth and Agency can connect their own AI keys.",
  },
  {
    id: "seo-aeo-geo",
    question: "What is the difference between SEO, AEO, and GEO?",
    answer:
      "SEO focuses on ranking links on search result pages. AEO targets featured answer boxes. GEO helps ensure AI assistants like ChatGPT Search, Perplexity, and Gemini can read your pages, cite your facts, and recommend your brand in buyer shortlists.",
  },
  {
    id: "engines-supported",
    question: "Which AI engines do you check?",
    answer:
      "ChatGPT (OpenAI), Perplexity and Gemini, with live web search. Free includes Gemini, Starter adds Perplexity, and Growth and Agency include all three.",
  },
  {
    id: "vs-monitors",
    question: "How is this different from prompt-monitoring tools?",
    answer:
      "Most tools only tell you whether AI mentions you. We also flag technical barriers, suggest edits, and let you check the published page again.",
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
    <section id="faq" className="relative border-t border-line/60 py-12 sm:py-20">
      <Container>
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="font-display text-[32px] font-medium leading-[1.1] tracking-[-0.02em] text-ink">
              FAQ
            </h2>
          </div>

          <div className="lg:col-span-8">
            <Accordion items={FAQ_ITEMS} />
          </div>
        </div>
      </Container>
    </section>
  );
}
