"use client";

import { ArrowUpRight } from "lucide-react";

import { Container } from "@/components/layout/Container";
import { DynamicCitationCloud } from "@/components/three/DynamicScenes";
import { Button } from "@/components/ui/Button";

export function FinalCTA() {
  const focusHeroInput = () => {
    const input = document.getElementById("hero-url-input") as HTMLInputElement | null;
    if (input) {
      input.scrollIntoView({ behavior: "smooth", block: "center" });
      window.setTimeout(() => input.focus(), 350);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <section className="border-t border-line py-16 sm:py-20">
      <Container>
        <div className="overflow-hidden rounded-[16px] border border-line bg-surface p-6 shadow-quiet sm:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <h2 className="font-display text-[32px] font-medium leading-[1.08] tracking-[-0.02em] text-ink sm:text-[42px]">
                Get on the shortlist.
              </h2>
              <Button type="button" variant="primary" size="lg" onClick={focusHeroInput}>
                <span>X-ray my site</span>
                <ArrowUpRight className="h-4 w-4" />
              </Button>
            </div>

            <div className="lg:col-span-7">
              <DynamicCitationCloud />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
