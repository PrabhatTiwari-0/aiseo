import { AlertTriangle, Check, Info, Sparkles, X } from "lucide-react";
import type { ReactNode } from "react";

export type StatusPillTone = "success" | "warning" | "error" | "neutral" | "simulated";

const TONE_CLASS: Record<StatusPillTone, string> = {
  success: "bg-success-subtle text-success-ink",
  warning: "bg-warning-subtle text-warning-ink",
  error: "bg-error-subtle text-error-ink",
  neutral: "bg-neutral-subtle text-ink-2",
  simulated: "bg-warning-subtle text-warning-ink",
};

function DefaultIcon({ tone }: { tone: StatusPillTone }) {
  if (tone === "success") return <Check className="h-3 w-3 shrink-0" aria-hidden />;
  if (tone === "warning") return <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden />;
  if (tone === "error") return <X className="h-3 w-3 shrink-0" aria-hidden />;
  if (tone === "simulated") return <Sparkles className="h-3 w-3 shrink-0" aria-hidden />;
  return <Info className="h-3 w-3 shrink-0" aria-hidden />;
}

export function StatusPill({
  tone = "neutral",
  icon,
  children,
  className = "",
  title,
}: {
  tone?: StatusPillTone;
  icon?: ReactNode | null;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex min-h-[22px] items-center gap-1 rounded-control px-2 py-0.5 text-caption whitespace-nowrap ${TONE_CLASS[tone]} ${className}`}
    >
      {icon === null ? null : (icon ?? <DefaultIcon tone={tone} />)}
      <span>{children}</span>
    </span>
  );
}
