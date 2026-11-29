import Link from "next/link";

import { Container } from "@/components/layout/Container";

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface py-14">
      <Container>
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-line bg-canvas font-mono text-[11px] font-semibold text-accent">
                A
              </span>
              <span className="text-[14px] font-semibold text-ink">AISEO</span>
            </div>
            <p className="max-w-xs text-[13px] leading-relaxed text-ink-2">
              Generative Engine Optimization and AI search visibility auditing for software teams and technical agencies.
            </p>
          </div>

          <div>
            <h3 className="mb-3 font-mono text-[11px] uppercase tracking-wider text-muted">
              Product
            </h3>
            <ul className="space-y-2 text-[13px] text-ink-2">
              <li><Link href="/workspace" className="hover:text-ink">3D Workspace</Link></li>
              <li><a href="#how-it-works" className="hover:text-ink">How it works</a></li>
              <li><a href="#capabilities" className="hover:text-ink">Capabilities</a></li>
              <li><a href="#pricing" className="hover:text-ink">Pricing</a></li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 font-mono text-[11px] uppercase tracking-wider text-muted">
              Resources
            </h3>
            <ul className="space-y-2 text-[13px] text-ink-2">
              <li><a href="#demo" className="hover:text-ink">Kova CRM Sandbox</a></li>
              <li><a href="#faq" className="hover:text-ink">Technical FAQ</a></li>
              <li><Link href="/workspace?tab=fixes" className="hover:text-ink">llms.txt &amp; JSON-LD Studio</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 font-mono text-[11px] uppercase tracking-wider text-muted">
              Architecture
            </h3>
            <ul className="space-y-2 text-[13px] text-ink-2">
              <li><span>FastAPI + Python Backend</span></li>
              <li><span>Gemini, Perplexity &amp; OpenAI</span></li>
              <li><span>Demo Mode &amp; Local SQLite</span></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-[12px] text-muted">
          <span>AISEO — Built for transparent AI search diagnostics.</span>
          <span className="font-mono">Illustrative sandbox data labeled clearly throughout.</span>
        </div>
      </Container>
    </footer>
  );
}
