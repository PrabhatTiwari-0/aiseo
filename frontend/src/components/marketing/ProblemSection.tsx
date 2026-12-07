import { Container } from "@/components/layout/Container";
import { GeoStory } from "@/components/marketing/GeoStory";

const COMPARISON_ROWS = [
  {
    dimension: "How buyers search",
    legacy: "Search short keywords, click 5–10 blue links, compare pricing manually.",
    aiseo: "Ask multi-constraint buyer questions inside Gemini, Perplexity, or ChatGPT.",
  },
  {
    dimension: "What crawlers ingest",
    legacy: "Googlebot executes JavaScript and indexes full pages for keyword matching.",
    aiseo: "Many AI fetchers skip heavy JS, read raw HTML, and extract isolated Q&A passages.",
  },
  {
    dimension: "How trust is decided",
    legacy: "Domain backlinks and on-page keyword density drive SERP position.",
    aiseo: "Third-party consensus (G2, Reddit, listicles) + structured JSON-LD verification.",
  },
  {
    dimension: "Where teams are blind",
    legacy: "Search Console shows clicks, never showing when AI omits you or quotes wrong pricing.",
    aiseo: "AISEO measures prompt rank, pricing accuracy, and the exact URLs cited by each engine.",
  },
];

export function ProblemSection() {
  return (
    <section id="problem" className="border-t border-line py-20 sm:py-24">
      <Container>
        <div className="max-w-3xl">
          <h2 className="font-display text-[34px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[40px]">
            Ranking on Google no longer guarantees being recommended.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-2">
            When an answer engine synthesizes a shortlist, missing structured entity data, blocked search bots, or absent third-party reviews quietly erase your brand from consideration.
          </p>
        </div>

        <GeoStory />

        <h3 className="mt-16 text-[20px] font-medium text-ink">What changed, in detail</h3>
        <div className="mt-4">
          <div className="overflow-hidden rounded-[12px] border border-line bg-surface">
            <div className="grid grid-cols-1 border-b border-line bg-subtle px-5 py-3 text-[11px] font-mono uppercase tracking-wider text-ink-2 sm:grid-cols-12">
              <div className="sm:col-span-3">Signal</div>
              <div className="hidden sm:col-span-4 sm:block">Traditional SEO</div>
              <div className="hidden sm:col-span-5 sm:block text-accent">AI Search &amp; AISEO</div>
            </div>

            <div className="divide-y divide-line">
              {COMPARISON_ROWS.map((row) => (
                <div key={row.dimension} className="grid gap-3 px-5 py-4 sm:grid-cols-12 sm:gap-4">
                  <div className="text-[13px] font-semibold text-ink sm:col-span-3">
                    {row.dimension}
                  </div>
                  <div className="text-[13px] leading-relaxed text-ink-2 sm:col-span-4">
                    {row.legacy}
                  </div>
                  <div className="text-[13px] leading-relaxed text-ink sm:col-span-5">
                    {row.aiseo}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
