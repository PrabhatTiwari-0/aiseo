"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FileText } from "lucide-react";
import type { ScanReport } from "@/types/aiseo";
import type { Task, Report } from "@/lib/siteHealth";

export function ClientBrief({
  scan,
  tasks,
  crawl,
  measured,
  example,
}: {
  scan: ScanReport;
  tasks: Task[];
  crawl?: Report;
  measured: boolean;
  example: boolean;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  const host = scan.url
    .split(/[?#]/)[0]
    .replace(/^https?:\/\//, "")
    .split("/")[0];
  const date = (value: Date) =>
    value.toLocaleDateString(undefined, {
      month: "short",
      year: "numeric",
      day: "numeric",
    });
  return (
    <>
      <button
        type="button"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 font-medium hover:bg-neutral-subtle"
        onClick={() => window.print()}
      >
        <FileText size={16} aria-hidden />
        Print or save brief
      </button>
      {createPortal(
        <article className="site-brief">
          <header>
            OpticGEO · {example ? "Example report" : "Website review"} · Scan
            from {date(new Date(scan.created_at))}
          </header>
          <h1>{host}</h1>
          <p>
            Page readiness {scan.technical_audit.readiness_score}/100 · AI
            visibility{" "}
            {measured
              ? scan.visibility.visibility_score + "/100"
              : "not measured"}
          </p>
          <p>
            {crawl
              ? "Crawl on " +
                date(new Date(crawl.at * 1000)) +
                " · " +
                crawl.checked +
                " of " +
                crawl.discovered +
                " destinations checked. " +
                (crawl.notices.length ? "Coverage was limited." : "")
              : "No completed site crawl. Page checks cover the submitted page."}
          </p>
          <h2>Recommended next steps</h2>
          {tasks.length === 0 && (
            <p>
              No open tasks in the available checks. Confirm any changes with a
              fresh scan.
            </p>
          )}
          {tasks.slice(0, 3).map((t, i) => (
            <section key={t.area + t.title}>
              <h3>
                {i + 1}. {t.title}
              </h3>
              <p>
                {t.area} · {t.reason}
              </p>
              <p>{t.fix}</p>
            </section>
          ))}
          <footer>
            Publish the changes, then repeat the relevant checks. Point gains
            are estimates. Readiness measures whether a page is easy for AI
            systems to read. It cannot predict recommendations or rankings.
          </footer>
        </article>,
        document.body,
      )}
    </>
  );
}
