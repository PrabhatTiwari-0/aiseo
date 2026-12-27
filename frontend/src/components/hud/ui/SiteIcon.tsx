"use client";

import { useState } from "react";

export function SiteIcon({
  domain,
  size = 16,
  className = "",
}: {
  domain: string;
  size?: number;
  className?: string;
}) {
  const clean = domain.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0] || "?";
  const [failed, setFailed] = useState(false);

  if (failed || !clean.includes(".")) {
    return (
      <span
        style={{ width: size, height: size }}
        className={`inline-flex shrink-0 items-center justify-center rounded-control border border-line bg-neutral-subtle text-caption font-semibold uppercase text-ink-2 ${className}`}
        aria-hidden
      >
        {clean[0]?.toUpperCase() ?? "?"}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(clean)}&sz=32`}
      alt=""
      loading="lazy"
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-[4px] bg-surface ${className}`}
    />
  );
}
