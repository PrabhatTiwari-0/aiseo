"use client";

import { ArrowLeft, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { BrandWordmark } from "@/components/brand/LogoMark";
import { NightMarketHero } from "@/components/three/NightMarketHero";
import type { Finding, ScenePhase } from "@/components/three/NightMarketScene";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { exampleFindings } from "@/lib/findings";

export type AuthScene = {
  findings: Finding[];
  siteLabel: string;
  phase: ScenePhase;
  /** Screen-reader description of what the scene shows. */
  label: string;
};

const EXAMPLE_SCENE: AuthScene = {
  findings: exampleFindings(),
  siteLabel: "yourbrand.com · example",
  phase: "example",
  label: "Example: Lens reading a sample site and marking what AI can and can't read",
};

/**
 * Full-page sign in / sign up / reset. The same Night Market lane as the site: the form is a
 * glass stall sign on the left, and on desktop Lens reads a stall on the right (the visitor's own
 * site when we have their free check, otherwise the worked example).
 */
export function AuthShell({
  title,
  subtitle,
  children,
  aside,
  scene,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  aside?: ReactNode;
  scene?: AuthScene;
}) {
  const s = scene ?? EXAMPLE_SCENE;
  const asideContent = aside ?? <DefaultAuthAside />;

  return (
    <main className="night-lane relative isolate flex min-h-[100svh] flex-col overflow-hidden text-ink">
      <header className="relative z-20 flex h-16 shrink-0 items-center justify-between gap-3 px-5 sm:px-8 lg:px-12">
        <Link
          href="/"
          className="inline-flex items-center rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <BrandWordmark />
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-neutral-subtle hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            <span>Back to site</span>
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <div className="relative grid flex-1 lg:grid-cols-12">
        <section className="relative z-10 flex flex-col justify-center px-5 pb-10 pt-6 sm:px-8 lg:col-span-5 lg:px-12 lg:pb-16 lg:pt-0">
          <div className="mx-auto w-full max-w-[440px] lg:mx-0 lg:ml-auto">
            <h1 className="font-display text-[30px] font-medium leading-[1.08] tracking-[-0.035em] text-ink [text-wrap:balance] sm:text-[38px]">
              {title}
            </h1>
            <p className="mt-3 max-w-[38ch] text-[15px] leading-relaxed text-ink-2">{subtitle}</p>

            <div className="glass relative mt-7 rounded-[18px] p-5 sm:p-6">
              <span
                aria-hidden
                className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-warning/80 to-transparent"
              />
              {children}
            </div>

            {/* Phones: the form is the task; the context follows it, plain, with no 3D. */}
            <div className="mt-10 border-t border-line/70 pt-6 lg:hidden">{asideContent}</div>

            <p className="mt-8 text-[12px] leading-relaxed text-muted">
              By continuing, you agree to OpticGEO&apos;s{" "}
              <Link href="/terms" className="text-ink-2 underline underline-offset-2 hover:text-ink">
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="text-ink-2 underline underline-offset-2 hover:text-ink">
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </section>

        <aside className="relative hidden flex-col lg:col-span-7 lg:flex">
          {/* Fade top and bottom so the lane's beams never stop at a hard canvas edge. */}
          <div
            className="pointer-events-none relative min-h-[440px] flex-1"
            style={{
              WebkitMaskImage: "linear-gradient(to bottom, transparent 0, #000 14%, #000 78%, transparent 100%)",
              maskImage: "linear-gradient(to bottom, transparent 0, #000 14%, #000 78%, transparent 100%)",
            }}
          >
            <div className="absolute inset-0">
              <NightMarketHero
                findings={s.findings}
                phase={s.phase}
                showLabels
                wide
                offsetX={0.75}
                siteLabel={s.siteLabel}
                label={s.label}
              />
            </div>
          </div>
          <div className="relative z-10 -mt-6 max-w-[460px] px-12 pb-14 xl:ml-[8%]">{asideContent}</div>
        </aside>
      </div>
    </main>
  );
}

export function DefaultAuthAside() {
  const steps = [
    "Check if AI crawlers can read your site",
    "See whether ChatGPT, Perplexity & Gemini recommend you",
    "Copy-paste /llms.txt & JSON-LD fixes, then verify live",
    "Track visibility & trusted third-party citations weekly",
  ];
  return (
    <div>
      <h2 className="font-display text-[22px] font-medium leading-tight tracking-[-0.03em] text-ink">
        Turn AI invisibility into verifiable fixes.
      </h2>
      <ul className="mt-4 space-y-2.5 text-[14px] text-ink-2">
        {steps.map((step) => (
          <li key={step} className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
            <span>{step}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
