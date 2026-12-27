"use client";

import { ArrowLeft, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { BrandWordmark } from "@/components/brand/LogoMark";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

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
  const asideContent = aside ?? <DefaultAuthAside />;

  return (
    <main className="account-page bg-canvas relative isolate flex min-h-[100svh] flex-col overflow-hidden text-ink">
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
        <section className="relative z-10 flex flex-col justify-center px-5 pb-10 pt-6 sm:px-8 lg:col-span-6 lg:px-12 lg:pb-16 lg:pt-0">
          <div className="mx-auto w-full max-w-[440px] lg:mx-0 lg:ml-auto">
            <h1 className="font-display text-[30px] font-medium leading-[1.08] tracking-[-0.035em] text-ink [text-wrap:balance] sm:text-[38px]">
              {title}
            </h1>
            <p className="mt-3 max-w-[38ch] break-words text-[15px] leading-relaxed text-ink-2">{subtitle}</p>

            <div className="mt-7">
              {children}
            </div>

            {/* Phones: the form is the task; the context follows it, plain, with no 3D. */}
            <div className="mt-10 break-words border-t border-line/70 pt-6 lg:hidden">{asideContent}</div>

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

        <aside className="hidden items-center px-12 lg:col-span-6 lg:flex">
          <div className="account-summary w-full max-w-md break-words rounded-xl border border-line bg-surface p-9">
            <div className="mb-6 border-b border-line pb-4 font-mono text-xs uppercase tracking-widest text-success-ink">OpticGEO / Workspace</div>
            {asideContent}
          </div>
        </aside>
      </div>
    </main>
  );
}

export function DefaultAuthAside() {
  const steps = [
    "Check if AI crawlers can read your site",
    "Measure recommendations with connected AI engines",
    "Copy suggested fixes and verify your changes",
    "Compare saved audits over time",
  ];
  return (
    <div>
      <h2 className="font-display text-[22px] font-medium leading-tight tracking-[-0.03em] text-ink">
        What you can do here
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
