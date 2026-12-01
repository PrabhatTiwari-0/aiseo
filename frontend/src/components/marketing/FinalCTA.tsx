import { ArrowRight } from "lucide-react";

import { Container } from "@/components/layout/Container";
import { ButtonLink } from "@/components/ui/Button";

export function FinalCTA() {
  return (
    <section className="border-t border-line py-20 sm:py-24">
      <Container>
        <div className="flex flex-col justify-between gap-8 rounded-[14px] border border-line bg-surface p-8 sm:p-12 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <h2 className="font-display text-[30px] font-medium leading-[1.12] tracking-[-0.02em] text-ink sm:text-[38px]">
              Inspect your site’s AI readiness and citation map in under a minute.
            </h2>
            <p className="mt-3 text-[15px] text-ink-2">
              Run an audit on your own URL: site checks, AI answers and a prioritised action plan in one place.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/workspace" variant="primary" size="lg">
              <span>Open Workspace</span>
              <ArrowRight className="h-4 w-4" />
            </ButtonLink>
            <ButtonLink href="#demo" variant="secondary" size="lg">
              <span>Try Quick Audit</span>
            </ButtonLink>
          </div>
        </div>
      </Container>
    </section>
  );
}
