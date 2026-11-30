"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CopyCodeBlock({
  title,
  subtitle,
  code,
}: {
  title: string;
  subtitle: string;
  code: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="overflow-hidden rounded-[10px] border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h3 className="text-xs font-semibold text-ink">{title}</h3>
          <p className="text-[11px] text-ink-2">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded-[6px] border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-subtle"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-success" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-ink-2" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="max-h-72 overflow-auto bg-canvas p-4 font-mono text-xs leading-relaxed text-ink">
        {code}
      </pre>
    </div>
  );
}
