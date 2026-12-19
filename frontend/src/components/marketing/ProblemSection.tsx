import { Container } from "@/components/layout/Container";
import { GeoStory } from "@/components/marketing/GeoStory";

export function ProblemSection({ headingAs: Heading = "h2" }: { headingAs?: "h1" | "h2" } = {}) {
  return (
    <section id="problem" className="border-t border-line py-16 sm:py-20">
      <Container>
        <div className="max-w-2xl">
          <Heading className="font-display text-[32px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[40px]">
            Ranking on Google no longer guarantees being recommended.
          </Heading>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
            Blocked bots, heavy JavaScript, and missing citations quietly erase you from AI shortlists.
          </p>
        </div>

        <GeoStory />

        <div className="mt-12 overflow-hidden rounded-[12px] border border-line bg-surface">
          <div className="border-b border-line bg-subtle/60 px-5 py-3">
            <h3 className="text-[15px] font-semibold text-ink">
              Traditional search vs AI recommendations
            </h3>
            <p className="mt-0.5 text-[13px] text-ink-2">
              You still need SEO. OpticGEO adds the part SEO tools don&apos;t measure.
            </p>
          </div>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison table (scrolls sideways)">
            <table className="w-full min-w-[480px] text-left text-[13px]">
              <thead className="border-b border-line text-ink-2">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Discipline</th>
                  <th className="px-5 py-2.5 font-medium">Goal</th>
                  <th className="px-5 py-2.5 font-medium">Measured by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                <tr>
                  <td className="px-5 py-3 font-medium text-ink">SEO (Search Engine Optimization)</td>
                  <td className="px-5 py-3 text-ink-2">Rank links on Google results pages</td>
                  <td className="px-5 py-3 text-ink-2">Keyword positions &amp; organic clicks</td>
                </tr>
                <tr>
                  <td className="px-5 py-3 font-medium text-ink">AEO (Answer Engine Optimization)</td>
                  <td className="px-5 py-3 text-ink-2">Win direct snippets &amp; voice answers</td>
                  <td className="px-5 py-3 text-ink-2">Featured answer boxes &amp; zero-click citations</td>
                </tr>
                <tr className="bg-accent/5">
                  <td className="px-5 py-3 font-semibold text-ink">
                    GEO (Generative Engine Optimization)
                  </td>
                  <td className="px-5 py-3 font-medium text-ink">
                    Get recommended inside ChatGPT, Perplexity &amp; Gemini
                  </td>
                  <td className="px-5 py-3 font-medium text-ink">
                    Brand mentions, rank &amp; trusted source citations
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </Container>
    </section>
  );
}
