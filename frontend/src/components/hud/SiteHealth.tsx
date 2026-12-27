"use client";
import { useEffect, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { EXAMPLE_SCAN_ID, authHeaders } from "@/lib/api";
import { visibilityState } from "@/lib/layers";
import { buildHealth, format, type Data } from "@/lib/siteHealth";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { ActionItem, ScanReport } from "@/types/aiseo";

const link =
  "inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent-ink hover:underline";
export function SiteHealth({
  report,
  items,
  plan = false,
  onFocusFix,
  loading = false,
  failed = false,
}: {
  report: ScanReport;
  items: ActionItem[];
  plan?: boolean;
  onFocusFix?: () => void;
  loading?: boolean;
  failed?: boolean;
}) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [filter, setFilter] = useState("All");
  const example = report.id === EXAMPLE_SCAN_ID;
  const workspace = useAiseoStore((s) => s.setActiveWorkspace);
  const openFix = useAiseoStore((s) => s.openFixItem);
  useEffect(() => {
    if (example) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const response = await fetch(
          "/api/scans/" + encodeURIComponent(report.id) + "/diagnostics",
          {
            headers: authHeaders(),
            cache: "no-store",
            signal: controller.signal,
          },
        );
        if (!response.ok) throw Error();
        const next: Data = await response.json();
        if (controller.signal.aborted) return;
        setData(next);
        setError(false);
        if (next.status === "running") timer = setTimeout(refresh, 3000);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [report.id, example, retry]);
  const measured = visibilityState(report) === "measured";
  const { tasks, broken, vitals, slow, crawl, groups } = buildHealth(
    report,
    items,
    measured,
    data,
  );
  const waiting = !example && !data && !error;
  const missing = example
    ? "Sample only"
    : error
      ? "Unavailable"
      : waiting
        ? "Loading…"
        : "No crawl";
  const visible =
    filter === "All" ? tasks : tasks.filter((t) => t.area === filter);
  const issues = Array.from(groups.values());
  const checks = report.technical_audit.render_check.page_checks ?? [];
  const flags = (area: string) => issues.filter((t) => t.area === area).length;
  const count = (area: string) =>
    flags(area)
      ? flags(area) + " to review"
      : checks.some((c) => c.area === area && c.state === "found")
        ? "No flags"
        : "Unchecked";
  const top = tasks[0];
  const highlighted = new Set([
    broken.length && "Broken links",
    slow.length && "Headers ≥ 1 s",
    vitals.some((v) => v.p75 > v.target) && "Web Vitals",
    ...issues.map((t) => t.area),
  ]);
  const stats = [
    [
      "Crawl coverage",
      crawl ? crawl.checked + " / " + crawl.discovered : missing,
    ],
    ["Broken links", crawl ? String(broken.length) : missing],
    ["Headers ≥ 1 s", crawl ? String(slow.length) : missing],
    [
      "Web Vitals",
      vitals.length
        ? vitals.filter((v) => v.p75 > v.target).length + " over target"
        : example
          ? "Sample only"
          : waiting
            ? "Loading…"
            : error
              ? "Unavailable"
              : "No samples",
    ],
    ["Search", count("Search")],
    ["Accessibility", count("Accessibility")],
    ["Mobile", count("Mobile")],
    [
      "AI visibility",
      measured
        ? report.visibility.visibility_score + "/100"
        : example
          ? "Example"
          : "Unmeasured",
    ],
  ];
  return (
    <section
      aria-label={plan ? "Prioritized actions" : "Website health"}
      className="min-w-0 rounded-card border border-line bg-surface text-sm [overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 px-4 pt-3 sm:px-5">
        <h2 className="text-lg font-semibold">
          {plan ? "Prioritized actions" : "Website health"}
        </h2>
        <button className={link} onClick={() => workspace("xray")}>
          Open site audit <ArrowRight size={16} />
        </button>
      </div>
      {error && (
        <p role="alert" className="px-4">
          Crawl and visitor data unavailable.{" "}
          <button className={link} onClick={() => setRetry((n) => n + 1)}>
            Retry
          </button>
        </p>
      )}
      {failed && (
        <p role="alert" className="p-4">
          Readiness fixes unavailable. Showing other findings.
        </p>
      )}
      {data?.status === "running" && (
        <p role="status" className="px-4">
          Crawling · {data.done} URLs processed. Results update on completion.
        </p>
      )}
      {data && ["cancelled", "interrupted"].includes(data.status) && (
        <p className="px-4">
          Latest run {data.status}. Only completed results appear here.
        </p>
      )}
      {!plan && (
        <>
          <dl className="mx-4 my-3 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:mx-5 lg:grid-cols-4">
            {stats.map(([name, value]) => (
              <div key={name} className="bg-canvas p-3">
                <dt className="text-xs text-ink-2">{name}</dt>
                <dd
                  className={
                    "mt-1 font-medium tabular-nums sm:text-base " +
                    (highlighted.has(name) ? "text-warning-ink" : "")
                  }
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="px-4 pb-3 text-xs text-ink-2 sm:px-5">
            {crawl
              ? "Last crawl · " +
                new Date(crawl.at * 1000).toLocaleString() +
                " · " +
                crawl.pages.length +
                (crawl.pages.length === 1 ? " site URL. " : " site URLs. ") +
                (crawl.notices.length ? "See audit for coverage limits. " : "")
              : ""}
            Markup checks cover the scanned page and any crawled HTML.
          </p>
          {vitals.length > 0 && (
            <details className="px-4 pb-4">
              <summary className="cursor-pointer">
                Visitor measurements · 28-day p75
              </summary>
              {vitals.map((v) => (
                <p key={v.device + v.key}>
                  {v.device} · {v.key} {format(v.key, v.p75)} · {v.n}{" "}
                  {v.n === 1 ? "sample" : "samples"}
                </p>
              ))}
            </details>
          )}
        </>
      )}
      {!plan ? (
        <button
          onClick={() => openFix(null)}
          className="flex w-full flex-wrap items-center justify-between gap-3 rounded-b-card border-t border-line bg-accent/5 p-4 text-left hover:bg-accent/10 sm:px-5"
        >
          <span className="min-w-0 flex-1 basis-52">
            <span className="block font-medium text-accent-ink">
              What to fix first
            </span>
            <span className="mt-1 block text-base font-medium">
              {waiting || loading
                ? "Checking priorities…"
                : (top?.title ??
                  (error || failed
                    ? "Review available results"
                    : "No open fixes in available checks"))}
            </span>
            {top && !waiting && !loading && (
              <span className="text-ink-2">
                {top.area} · {top.reason}
              </span>
            )}
          </span>
          <span className={link}>
            Open action plan <ArrowRight size={16} />
          </span>
        </button>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-4 sm:px-5">
            <p className="max-w-xl text-ink-2">
              Availability comes first, then access and visitor experience.
              Within each priority, wider impact comes first. Readiness fixes
              use estimated gain.
            </p>
            <label>
              Area{" "}
              <select
                className="min-h-11 max-w-full rounded-lg border border-line bg-canvas px-2"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                {[
                  "All",
                  ...new Set(tasks.map((t) => t.area)),
                  ...(filter !== "All" && !tasks.some((t) => t.area === filter)
                    ? [filter]
                    : []),
                ].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
          </div>
          {waiting || loading ? (
            <p className="p-4" role="status">
              Checking priorities…
            </p>
          ) : !visible.length ? (
            <p className="p-4">
              No open fixes in these results. Review coverage and verify any
              completed fixes below.
            </p>
          ) : (
            <ol className="divide-y divide-line border-t border-line">
              {visible.map((t) => (
                <li key={t.area + t.title}>
                  <details className="group">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-neutral-subtle sm:px-5">
                      <span className="font-mono text-ink-2">
                        {String(tasks.indexOf(t) + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs text-ink-2">
                          {t.area} · {t.reason}
                        </span>
                        <span className="font-medium">{t.title}</span>
                      </span>
                      <ChevronDown
                        size={16}
                        className="shrink-0 group-open:rotate-180"
                      />
                    </summary>
                    <div className="bg-canvas px-4 py-3 sm:px-12">
                      <p>{t.fix}</p>
                      <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-auto pl-5 text-ink-2">
                        {t.evidence.map((e, i) => (
                          <li key={i}>{e}</li>
                        ))}
                      </ul>
                      {t.category ? (
                        <button
                          className={link}
                          onClick={() => {
                            openFix(t.category!);
                            onFocusFix?.();
                          }}
                        >
                          Open readiness fix →
                        </button>
                      ) : t.area === "AI visibility" ? (
                        <button
                          className={link}
                          onClick={() => workspace("constellation")}
                        >
                          Review AI answers →
                        </button>
                      ) : (
                        <button
                          className={link}
                          onClick={() => workspace("xray")}
                        >
                          Review site audit →
                        </button>
                      )}
                    </div>
                  </details>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
