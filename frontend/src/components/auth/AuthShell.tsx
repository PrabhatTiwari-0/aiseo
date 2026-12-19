"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { CheckCircle2, Sparkles } from "lucide-react";

import { BrandWordmark } from "@/components/brand/LogoMark";
import { DynamicAuth3DOrbit } from "@/components/three/DynamicScenes";

export function AuthShell({
  title,
  subtitle,
  children,
  aside,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-canvas text-ink">
      <div className="grid min-h-screen w-full lg:grid-cols-12">
        <div className="flex flex-col justify-between px-6 py-8 sm:px-10 lg:col-span-6 lg:px-14 lg:py-12">
          <div className="mx-auto w-full max-w-md lg:mx-0 lg:ml-auto lg:mr-8">
            <Link href="/" className="inline-flex items-center rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
              <BrandWordmark />
            </Link>

            <div className="mt-8 max-w-md sm:mt-10">
              <h1 className="font-display text-[32px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[36px]">
                {title}
              </h1>
              <p className="mt-2.5 text-[14px] leading-relaxed text-ink-2">{subtitle}</p>

              <div className="mt-6">{children}</div>
            </div>

            {/* Below the form on phones: the form is the task, the aside is context. */}
            {aside && (
              <div className="mt-10 rounded-[12px] border border-white/15 bg-[#090D0B] p-4 text-[#F4F5F4] lg:hidden">
                {aside}
              </div>
            )}
          </div>

          <p className="mx-auto mt-8 w-full max-w-md text-[12px] text-muted lg:mx-0 lg:ml-auto lg:mr-8">
            By continuing, you agree to OpticGEO&apos;s{" "}
            <Link href="/terms" className="text-ink-2 underline hover:text-ink">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-ink-2 underline hover:text-ink">
              Privacy Policy
            </Link>
            .
          </p>
        </div>

        <aside className="relative hidden overflow-hidden border-l border-line bg-[#090D0B] px-10 py-12 lg:col-span-6 lg:flex lg:flex-col lg:items-center lg:justify-center">
          <DynamicAuth3DOrbit />

          <div
            className="pointer-events-none relative z-10 w-full max-w-md rounded-[16px] border border-white/15 p-6 text-[#F4F5F4] shadow-2xl backdrop-blur-xl"
            style={{ backgroundColor: "rgba(11, 15, 13, 0.78)" }}
          >
            <div className="pointer-events-auto">{aside ?? <DefaultAuthAside />}</div>
          </div>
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
    <div className="space-y-4">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-[#34D399]">
        <Sparkles className="h-3 w-3" aria-hidden />
        Full-loop AI visibility
      </span>
      <h2 className="font-display text-[25px] font-medium leading-tight tracking-[-0.02em] text-[#F4F5F4]">
        Turn AI invisibility into verifiable fixes.
      </h2>
      <ul className="space-y-2.5 text-[13.5px] text-[#D4D4D8]">
        {steps.map((step) => (
          <li key={step} className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" aria-hidden />
            <span>{step}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
