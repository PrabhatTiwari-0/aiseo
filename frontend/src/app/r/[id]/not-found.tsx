import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";

export default function MissingScorecard() {
  return <><Navbar /><main className="mx-auto max-w-2xl px-5 py-24">

            <div className="rounded-[12px] border border-line bg-surface p-8 text-center">
              <h1 className="font-display text-[28px] font-medium text-ink">
                Scorecard unavailable
              </h1>
              <p className="mt-2 text-[14px] text-ink-2">
                This report hasn&apos;t been shared publicly or no longer exists.
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <Link
                  href="/"
                  className="inline-flex h-9 items-center rounded-[8px] bg-accent-solid px-4 text-[13px] font-medium text-white hover:bg-accent-hover dark:text-accent-fg"
                >
                  Check your own site →
                </Link>
              </div>
            </div>

  </main></>;
}
