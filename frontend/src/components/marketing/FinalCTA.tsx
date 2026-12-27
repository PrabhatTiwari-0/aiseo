"use client";

import Link from "next/link";
import { Container } from "@/components/layout/Container";

export function FinalCTA() {
  return (
    <section className="border-t border-line py-12 lg:py-20">
      <Container className="flex flex-wrap items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-medium tracking-tight sm:text-4xl">What can crawlers see on your site?</h2>
          <p className="mt-3 text-ink-2">Run a free check without creating an account.</p>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Link href="/pricing" className="text-sm font-medium text-ink-2 underline underline-offset-4">Compare plans</Link>
          <Link href="/#top" className="rounded-lg bg-accent px-5 py-3 font-semibold text-accent-fg hover:bg-accent-hover"
            onClick={event => {
              const input = document.getElementById("hero-url-input");
              if (input && !event.metaKey && !event.ctrlKey) {
                event.preventDefault();
                input.focus({ preventScroll: true });
                input.scrollIntoView({ block: "center" });
              }
            }}>Check my site ↑</Link>
        </div>
      </Container>
    </section>
  );
}
