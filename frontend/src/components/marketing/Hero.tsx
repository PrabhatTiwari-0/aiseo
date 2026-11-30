import { ArrowRight } from "lucide-react";

import { Container } from "@/components/layout/Container";
import { ProductPreview } from "@/components/marketing/ProductPreview";
import { DynamicHeroArtifact } from "@/components/three/DynamicScenes";
import { ButtonLink } from "@/components/ui/Button";

export function Hero() {
  return (
    <section className="pb-16 pt-14 sm:pb-24 sm:pt-20">
      <Container>
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h1 className="font-display text-[44px] font-medium leading-[1.03] tracking-[-0.025em] text-ink sm:text-[60px] lg:text-[68px]">
              Know why AI engines cite your{" "}
              <em className="italic text-accent">competitors</em> instead of you.
            </h1>

            <p className="mt-6 max-w-2xl text-[16px] leading-relaxed text-ink-2 sm:text-[18px]">
              AISEO audits how crawlers like OAI-SearchBot and PerplexityBot read your HTML, measures brand share-of-voice across Gemini, Perplexity, and ChatGPT Search, and generates the exact{" "}
              <code className="font-mono text-[14px] text-ink">/llms.txt</code>, JSON-LD, and citation outreach targets to fix it.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ButtonLink href="#demo" variant="primary" size="lg">
                <span>Run a Free Audit</span>
                <ArrowRight className="h-4 w-4" />
              </ButtonLink>
              <ButtonLink href="/workspace" variant="secondary" size="lg">
                <span>Open Workspace</span>
              </ButtonLink>
            </div>

            <p className="mt-4 font-mono text-[12px] text-muted">
              Deterministic site checks &amp; Demo Mode out of the box, or plug in your Gemini / Perplexity / OpenAI keys.
            </p>
          </div>

          <div className="hidden md:block lg:col-span-5">
            <DynamicHeroArtifact />
          </div>
        </div>

        <div className="mt-14">
          <ProductPreview />
        </div>
      </Container>
    </section>
  );
}
