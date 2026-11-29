import type { ReactNode } from "react";

type Tone = "neutral" | "accent" | "success" | "warning" | "error";

const TONE_CLASSES: Record<Tone, string> = {
  neutral: "border-line bg-subtle text-ink-2",
  accent: "border-accent/30 bg-accent/10 text-accent",
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  error: "border-error/30 bg-error/10 text-error",
};

export function Badge({
  tone = "neutral",
  mono = false,
  className = "",
  children,
}: {
  tone?: Tone;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium leading-tight ${
        mono ? "font-mono uppercase tracking-wider" : ""
      } ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
