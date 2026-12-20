"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { useAiseoStore } from "@/store/useAiseoStore";

/** Switches between the market by night (dark) and by day (light). The choice is saved. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useAiseoStore((s) => s.theme);
  const setTheme = useAiseoStore((s) => s.setTheme);
  // The saved theme is only known in the browser; render a neutral button until mounted.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const next = theme === "light" ? "dark" : "light";
  const label = mounted ? `Switch to ${next} mode` : "Switch colour mode";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={label}
      title={label}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-line/70 text-ink-2 transition-colors hover:bg-neutral-subtle hover:text-ink ${className}`}
    >
      {mounted && theme === "light" ? <Moon className="h-4 w-4" aria-hidden /> : <Sun className="h-4 w-4" aria-hidden />}
    </button>
  );
}
