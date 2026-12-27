"use client";

import { Check, Download, ChevronDown, CircleAlert, Minus, Search, Share2, Smartphone, Accessibility } from "lucide-react";
import { useState } from "react";
import type { PageCheck } from "@/types/aiseo";

const areas = { Search, Accessibility, Mobile: Smartphone, Sharing: Share2 };

export function PageChecks({ rows, url, example = false }: { rows: PageCheck[]; url: string; example?: boolean }) {
  const [filter, setFilter] = useState(false);
  const flagged = rows.filter(row => row.state === "review");
  if (!rows.length) return null;
  const page = url.split(/[?#]/)[0];
  const checklist = [
    example ? "OpticGEO / Sample page checks" : "OpticGEO / Page checks",
    page, "HTML checks only. These do not affect your AI readiness score.", "",
    ...rows.map(row => [
      `${row.state === "review" ? "[ ]" : row.state === "na" ? "[-]" : "[x]"} ${row.area} / ${row.label}`,
      row.detail, row.fix, "",
    ].filter(Boolean).join("\n")),
  ].join("\n\n");
  return (
    <section className="check-report" aria-label="Page checks">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight">{example ? "Sample page checks" : "Page checks"}</h2>
        {flagged.length > 0 && (
          <button className="check-filter" type="button" onClick={() => setFilter(!filter)} aria-pressed={filter}>
            {filter ? "Show all checks" : `Review only (${flagged.length})`}
          </button>
        )}
      </div>
      <p className="mb-5 mt-1 text-sm text-ink-2">
        {flagged.length ? `${flagged.length} ${flagged.length === 1 ? "item" : "items"} to review` : "No flags in the checked markup"} · Separate from AI readiness
      </p>
      {Object.entries(areas).map(([name, Icon]) => {
        const group = rows.filter(row => row.area === name);
        const issues = group.filter(row => row.state === "review");
        const list = filter ? issues : group;
        if (!list.length) return null;
        return (
          <details key={name + filter} open={filter || undefined}>
            <summary>
              <Icon size={18} aria-hidden />
              <span className="flex-1 font-medium">{name}</span>
              <span className={issues.length ? "text-warning-ink" : "text-success-ink"}>
                {issues.length ? `${issues.length} to review` : "No flags"}
              </span>
              <ChevronDown size={16} aria-hidden />
            </summary>
            <ul>
              {list.map(row => {
                const status = row.state === "review" ? "Review" : row.state === "na" ? "Not applicable" : "Checked";
                const Mark = row.state === "review" ? CircleAlert : row.state === "na" ? Minus : Check;
                return (
                  <li key={row.label} className="flex gap-3 py-3">
                    <Mark size={16} className="mt-0.5 shrink-0" aria-hidden />
                    <div>
                      <p className="font-medium"><span className="sr-only">{status} — </span>{row.label}</p>
                      <p className="text-ink-2">{row.detail}</p>
                      {row.fix && <p className="mt-1">{row.fix}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-md text-xs leading-relaxed text-ink-2">One page’s source HTML. Test accessibility with people and measure speed in a browser.</p>
        <a className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent-ink hover:underline"
          download="opticgeo-page-checks.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(checklist)}`}>
          <Download size={16} aria-hidden /> Download checklist
        </a>
      </div>
    </section>
  );
}
