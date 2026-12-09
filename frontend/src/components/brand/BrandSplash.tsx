"use client";

import { useEffect, useState } from "react";

import { LogoMark } from "@/components/brand/LogoMark";

const SPLASH_KEY = "opticgeo.splashSeen";

/** Subtle ~0.9s initial site-opening logo reveal (plays once per browser session, skips reduced-motion). */
export function BrandSplash() {
  const [phase, setPhase] = useState<"idle" | "showing" | "fading" | "done">("idle");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let alreadySeen = false;
    try {
      alreadySeen = window.sessionStorage.getItem(SPLASH_KEY) === "1";
    } catch {
      alreadySeen = false;
    }

    if (reduced || alreadySeen) {
      setPhase("done");
      return;
    }

    try {
      window.sessionStorage.setItem(SPLASH_KEY, "1");
    } catch {
      // Ignore storage failures.
    }

    setPhase("showing");
    const fadeTimer = window.setTimeout(() => setPhase("fading"), 900);
    const doneTimer = window.setTimeout(() => setPhase("done"), 1220);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  if (phase === "idle" || phase === "done") return null;

  return (
    <div
      aria-hidden
      style={{ backgroundColor: "color-mix(in srgb, var(--bg) 94%, transparent)" }}
      className={`pointer-events-none fixed inset-0 z-[70] flex items-center justify-center backdrop-blur-md transition-opacity duration-300 ${
        phase === "fading" ? "opacity-0" : "opacity-100"
      }`}
    >
      <div className="flex flex-col items-center gap-3.5">
        <div className="relative flex items-center justify-center">
          <span className="optic-pulse-ring absolute inset-0 rounded-[16px] border border-accent/40" />
          <LogoMark size={60} animated className="shadow-quiet-lg" />
        </div>
        <div className="optic-wordmark-rise flex items-center gap-1.5">
          <span className="text-[20px] font-semibold tracking-tight text-ink">
            Optic<span className="text-accent">GEO</span>
          </span>
        </div>
      </div>
    </div>
  );
}
