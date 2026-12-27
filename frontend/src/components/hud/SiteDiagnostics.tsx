"use client";

import { useCallback, useEffect, useState } from "react";
import { authHeaders } from "@/lib/api";

import { type Data, type Lab, type Report, goals, format } from "@/lib/siteHealth";
const button =
  "min-h-10 rounded-lg border border-line px-3 text-sm font-medium hover:bg-subtle disabled:opacity-50";
const primary =
  "min-h-11 rounded-lg bg-accent px-4 font-semibold text-accent-fg disabled:opacity-50";

function CrawlResults({ report: r }: { report: Report }) {
  const [view, setView] = useState("Pages");
  const [query, setQuery] = useState("");
  const broken = r.links.filter((link) =>
    ["missing", "loop"].includes(link.state),
  );
  const slow = [...r.pages].sort(
    (a, b) => (b.first_ms ?? 0) - (a.first_ms ?? 0),
  );
  const match = (s: string) => s.toLowerCase().includes(query.toLowerCase());
  const links = (view === "Broken links" ? broken : r.links).filter((l) =>
    match([l.target, l.source, l.text, l.state, l.status].join(" ")),
  );
  const pages = (view === "Performance" ? slow : r.pages).filter((p) =>
    match([p.url, p.title, p.state, p.status].join(" ")),
  );
  const isPage = ["Pages", "Performance"].includes(view);
  function download() {
    const data = URL.createObjectURL(
      new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = data;
    a.download = "site-crawl.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(data), 1000);
  }
  return (
    <div className="mt-6 space-y-4 border-t border-line pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">
          {r.pages.length} site URL{r.pages.length !== 1 ? "s" : ""} ·{" "}
          {broken.length} broken link{broken.length !== 1 ? "s" : ""}
        </h3>
        <button onClick={download} className={button}>
          Export JSON
        </button>
      </div>
      <p>
        {r.checked} of {r.discovered} discovered destinations checked in{" "}
        {r.seconds}s · {new Date(r.at * 1000).toLocaleString()}
      </p>
      {r.notices.map((note, i) => (
        <p key={i} className="text-warning-ink">
          {note}
        </p>
      ))}
      <div className="flex flex-wrap gap-2">
        {["Pages", "Broken links", "All links", "Performance"].map((tab) => (
          <button
            key={tab}
            aria-pressed={view === tab}
            className={
              button +
              " aria-pressed:border-accent aria-pressed:text-accent-ink"
            }
            onClick={() => {
              setView(tab);
              setQuery("");
            }}
          >
            {tab}
          </button>
        ))}
      </div>
      <input
        type="search"
        className="w-full rounded-lg border border-line bg-canvas p-3"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter URLs, status or titles"
        aria-label="Filter crawl results"
      />
      {view === "Performance" && (
        <p>
          Slowest response headers first. These server fetches include DNS and
          connection setup. Body size excludes subresources. Browser timings
          appear under Web Vitals.
        </p>
      )}
      {view === "Broken links" && (
        <p>
          Only 404, 410 and redirect loops. Check All links for restrictions,
          errors and untested destinations.
        </p>
      )}
      <div className="max-h-[460px] divide-y divide-line overflow-auto [overflow-wrap:anywhere]">
        {isPage
          ? pages.map((p) => (
              <details key={p.url} className="py-3">
                <summary className="cursor-pointer font-medium">
                  {p.status ?? "—"} · {p.state} · {p.url}
                  <span className="block pl-4 text-sm text-ink-2">
                    {p.first_ms !== undefined
                      ? p.first_ms +
                        " ms to headers · " +
                        p.total_ms +
                        " ms total · " +
                        Math.ceil((p.size ?? 0) / 1024) +
                        " KB"
                      : "Timing unavailable"}
                    {p.issues && " · " + p.issues.length + " markup flags"}
                  </span>
                </summary>
                <div className="space-y-2 p-3">
                  {p.final !== p.url && <p>Redirect destination · {p.final}</p>}
                  {p.issues && (
                    <p>
                      {p.title || "No title"} · {p.scripts} linked scripts
                    </p>
                  )}
                  {p.issues?.map((issue) => (
                    <p key={issue.label}>
                      <b>{issue.label}</b> · {issue.fix}
                    </p>
                  ))}
                </div>
              </details>
            ))
          : links.map((l, i) => (
              <div key={i} className="space-y-1 py-3">
                <p className="font-semibold">
                  {l.status ?? "—"} · {l.state} · {l.text || "Unnamed link"}
                </p>
                <p>From {l.source}</p>
                <p>To {l.target}</p>
                {l.final && l.final !== l.target && (
                  <p>Redirects to {l.final}</p>
                )}
              </div>
            ))}
        {!(isPage ? pages : links).length && (
          <p className="py-3">No matching results in this crawl.</p>
        )}
      </div>
    </div>
  );
}

export function SiteDiagnostics({
  id,
  example,
}: {
  id: string;
  example: boolean;
}) {
  const [data, setData] = useState<Data>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(25);
  const [external, setExternal] = useState(false);
  const [device, setDevice] = useState("mobile");
  const [lab, setLab] = useState<Lab>();
  const [open, setOpen] = useState(false);
  const base = "/api/scans/" + encodeURIComponent(id) + "/";
  const load = useCallback(async () => {
    const res = await fetch(base + "diagnostics", {
      headers: authHeaders(),
      cache: "no-store",
    });
    if (!res.ok)
      throw Error("Sign in and open your own saved scan to run diagnostics.");
    setData(await res.json());
    setError("");
  }, [base]);
  const running = data?.status === "running";
  useEffect(() => {
    if (example || !open) return;
    const refresh = () => load().catch((e) => setError(e.message));
    void refresh();
    if (running) {
      const timer = setInterval(refresh, 2500);
      return () => clearInterval(timer);
    }
  }, [load, example, running, open]);
  async function act(path: string, method = "POST") {
    setBusy(true);
    try {
      const res = await fetch(base + path, {
        method,
        headers: authHeaders({ "Content-Type": "application/json" }),
        body:
          path === "crawl" && method === "POST"
            ? JSON.stringify({ limit, external })
            : undefined,
      });
      if (!res.ok) throw Error((await res.json()).detail || "Request failed");
      await load();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function importLab(file?: File) {
    if (!file || !data) return;
    try {
      if (file.size > 64000) throw Error();
      const parsed: Lab = JSON.parse(await file.text());
      if (
        !Array.isArray(parsed.results) ||
        parsed.results.length !== 2 ||
        new Set(parsed.results.map((r) => r.device)).size !== 2 ||
        !Number.isFinite(Date.parse(parsed.at))
      )
        throw Error();
      const source = new URL(data.url);
      for (const row of parsed.results) {
        const page = new URL(row.url);
        if (
          !row.metrics ||
          typeof row.metrics !== "object" ||
          Array.isArray(row.metrics) ||
          page.origin !== source.origin ||
          page.pathname !== source.pathname ||
          !["desktop", "mobile"].includes(row.device) ||
          ![row.load, row.resources, ...Object.values(row.metrics)].every(
            (n) => Number.isFinite(n) && n >= 0,
          )
        )
          throw Error();
      }
      setLab(parsed);
      setError("");
    } catch {
      setError(
        "Choose the lab JSON for this page, generated by scripts/lab.mjs.",
      );
    }
  }
  return (
    <details
      className="min-w-0 rounded-xl border border-line bg-surface p-4 text-sm sm:p-5"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer text-base font-semibold">
        Site crawl, broken links &amp; Web Vitals
      </summary>
      {example ? (
        <p className="mt-3">
          Open a saved scan of your own site to crawl it or collect visitor
          measurements.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {error && (
            <p role="alert" className="text-error-ink">
              {error}{" "}
              <button
                className="underline"
                onClick={() => load().catch(() => setError(error))}
              >
                Retry
              </button>
            </p>
          )}
          {data && (
            <>
              <p className="break-all font-medium">{data.url}</p>
              <p className="text-ink-2">
                Only crawl sites you’re authorized to test. Follows same-origin
                links and sitemaps for up to 150 seconds. Respects robots.txt.
                Skips scripts and forms.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <label>
                  URL limit{" "}
                  <select
                    disabled={running}
                    className="rounded border border-line bg-canvas p-2"
                    value={limit}
                    onChange={(e) => setLimit(Number(e.target.value))}
                  >
                    {[10, 25, 50, 100, 200].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <input
                    type="checkbox"
                    disabled={running}
                    checked={external}
                    onChange={(e) => setExternal(e.target.checked)}
                  />{" "}
                  Check up to 15 external links
                </label>
                <button
                  disabled={busy}
                  className={primary}
                  onClick={() => act("crawl", running ? "DELETE" : "POST")}
                >
                  {running ? "Stop crawl" : "Run site crawl"}
                </button>
              </div>
              <p role="status">
                {running
                  ? data.done + " URLs checked · You can leave this page."
                  : data.status === "idle"
                    ? ""
                    : "Last run · " + data.status}
              </p>
              {data.report && (
                <CrawlResults key={data.report.at} report={data.report} />
              )}
              <div className="space-y-4 border-t border-line pt-5">
                <h3 className="text-lg font-semibold">Core Web Vitals</h3>
                <p>
                  Visitor measurements · 75th percentile over the last 28 days,
                  up to 30,000 observations. Includes all instrumented pages on
                  this origin. Small samples are preliminary.
                </p>
                <div className="flex flex-wrap gap-2">
                  {["mobile", "desktop"].map((d) => (
                    <button
                      key={d}
                      className={
                        button + " capitalize aria-pressed:border-accent"
                      }
                      aria-pressed={device === d}
                      onClick={() => setDevice(d)}
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    className={button}
                    onClick={() => load().catch((e) => setError(e.message))}
                  >
                    Refresh
                  </button>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  {Object.entries(goals).map(([key, [label, goal, tip]]) => {
                    const item = data.metrics[device + "." + key];
                    return (
                      <div
                        key={key}
                        className="space-y-2 rounded-lg border border-line p-3"
                      >
                        <p>
                          {key} · {label}
                        </p>
                        <strong className="block text-lg">
                          {item ? format(key, item.p75) : "No samples"}
                        </strong>
                        <p className="text-ink-2">
                          Target ≤ {format(key, goal)} · {item?.n ?? 0} samples
                        </p>
                        {item && item.p75 > goal && <p>{tip}</p>}
                      </div>
                    );
                  })}
                </div>
                <p>
                  INP needs a real interaction. Install only with appropriate
                  visitor consent. The script reports metrics, random
                  measurement IDs and device class, without sending page URLs.
                </p>
                {data.token ? (
                  <>
                    <p>
                      Place this script on {new URL(data.url).origin}. Use a
                      public HTTPS OpticGEO address for deployed sites.
                      Localhost is for testing only.
                    </p>
                    <textarea
                      aria-label="Web Vitals snippet"
                      readOnly
                      className="w-full rounded-lg border border-line bg-canvas p-3 font-mono"
                      onFocus={(e) => e.target.select()}
                      value={`<script defer src="${location.origin}/api/vitals/${data.token}.js"></script>`}
                    />
                    <button
                      disabled={busy}
                      className={button}
                      onClick={() => {
                        if (
                          confirm(
                            "Disable this script and delete all visitor metrics for this scan?",
                          )
                        )
                          void act("monitor", "DELETE");
                      }}
                    >
                      Disable and delete samples
                    </button>
                  </>
                ) : (
                  <button
                    disabled={busy}
                    className={button}
                    onClick={() => act("monitor")}
                  >
                    Create monitoring snippet
                  </button>
                )}
              </div>
              <details className="space-y-3 border-t border-line pt-4">
                <summary className="cursor-pointer font-semibold">
                  Local Chrome lab test
                </summary>
                <p>
                  From the project’s frontend directory, run{" "}
                  <code>node scripts/lab.mjs URL</code> with your authorized
                  page address. Import opticgeo-lab.json below. Results stay in
                  this view and are separate from visitor data.
                </p>
                <input
                  className="max-w-full"
                  aria-label="Import lab JSON"
                  type="file"
                  accept=".json"
                  onChange={(e) => importLab(e.target.files?.[0])}
                />
                {lab?.results.map((run, i) => (
                  <p key={i} className="capitalize">
                    {run.device} · {Math.round(run.load)} ms load ·{" "}
                    {run.resources} resources
                    <br />
                    {["TTFB", "FCP", "LCP", "CLS", "INP"]
                      .map(
                        (k) =>
                          k +
                          " " +
                          (run.metrics[k] == null
                            ? "—"
                            : format(k, run.metrics[k])),
                      )
                      .join(" · ")}
                  </p>
                ))}
              </details>
            </>
          )}
        </div>
      )}
    </details>
  );
}
