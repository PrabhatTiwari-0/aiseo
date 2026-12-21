"use client";

import type { EngineName } from "@/types/aiseo";

export function EngineLogo({
  engine,
  size = 16,
  className = "",
}: {
  engine: EngineName | string;
  size?: number;
  className?: string;
}) {
  const e = engine.toLowerCase();
  if (e === "gemini") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={`shrink-0 ${className}`}
        aria-hidden
      >
        <path
          d="M12 2C12 7.52 16.48 12 22 12C16.48 12 12 16.48 12 22C12 16.48 7.52 12 2 12C7.52 12 12 7.52 12 2Z"
          fill="#2563EB"
        />
      </svg>
    );
  }
  if (e === "perplexity") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={`shrink-0 ${className}`}
        aria-hidden
      >
        <path
          d="M12 2V22M4 6L12 12L20 6M4 18L12 12L20 18M4 6V18M20 6V18"
          stroke="#0D9488"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (e === "openai") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={`shrink-0 ${className}`}
        aria-hidden
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7" />
        <path
          d="M12 3V12L19.5 16.5M12 12L4.5 16.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`shrink-0 text-muted ${className}`}
      aria-hidden
    >
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.7" strokeDasharray="3 3" />
    </svg>
  );
}

export function engineDisplayName(engine: EngineName | string): string {
  const e = engine.toLowerCase();
  if (e === "gemini") return "Gemini";
  if (e === "perplexity") return "Perplexity";
  if (e === "openai") return "ChatGPT";
  return "Demo";
}
