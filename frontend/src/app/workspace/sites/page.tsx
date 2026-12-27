"use client";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, Globe2, Plus } from "lucide-react";
import { authHeaders } from "@/lib/api";

type Site = {
  site: string;
  brand: string;
  scan: string;
  at: number;
  score: number | null;
  previous: number | null;
  alerts: number;
  flags: number;
  broken?: number;
  crawl_at?: number;
  schedule: { cadence: string; next_run_at: string } | null;
};
const states = {
  open: "Open",
  working: "In progress",
  pending: "Marked fixed",
  verified: "Verified",
  unconfirmed: "Not rechecked",
};
type Fix = {
  key: string;
  observation: number;
  kind: string;
  url: string;
  label: string;
  status: keyof typeof states;
  at: number;
  returned?: boolean;
};
const control =
  "inline-flex items-center justify-center gap-2 rounded-lg min-h-11 border border-line bg-surface px-3 font-medium hover:bg-neutral-subtle";
const link =
  "inline-flex items-center min-h-11 font-medium text-accent-ink hover:underline";
const date = (at: number) =>
  new Date(at * 1000).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const host = (site: string) => {
  try {
    return new URL(site).host;
  } catch {
    return site;
  }
};
async function load<T>(path: string, data?: object): Promise<T> {
  const res = await fetch("/api/sites" + path, {
    method: data ? "PUT" : "GET",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: data ? JSON.stringify(data) : undefined,
    cache: "no-store",
  });
  if (res.status === 401) {
    window.location.replace(
      "/login?next=" + encodeURIComponent(location.pathname + location.search),
    );
    throw Error("Sign in to view your websites.");
  }
  if (!res.ok)
    throw Error(
      res.status === 409
        ? "This check has changed. Refresh to see the latest results."
        : "Could not load your websites. Refresh to retry.",
    );
  return res.json();
}
function Queue({ site }: { site: Site }) {
  const [items, setItems] = useState<Fix[]>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [filter, setFilter] = useState("all");
  const path = "/" + encodeURIComponent(site.scan) + "/fixes";
  useEffect(() => {
    let active = true;
    load<Fix[]>(path)
      .then((x) => {
        if (active) setItems(x);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [path]);
  async function update(item: Fix, status: string) {
    setBusy(true);
    setError("");
    try {
      setItems(
        await load<Fix[]>(path, {
          issue: item.key,
          observation: item.observation,
          status,
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const visible = items?.filter((i) => filter === "all" || filter === i.status);
  const verified = items?.filter((i) => i.status === "verified").length;
  return (
    <div className="border-t border-line bg-canvas p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">
          Fix tracker{" "}
          {items && (
            <span className="ml-1 text-sm font-normal text-ink-2">
              {verified} of {items.length} verified
            </span>
          )}
        </h3>
        <select
          className={control}
          aria-label="Filter fixes"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All fixes</option>
          {Object.entries(states).map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
      </div>
      <p className="my-3 max-w-2xl text-ink-2">
        Mark a fix after you make the change. Run another page scan or site
        crawl to verify it. A failed check reopens the issue.
      </p>
      {error && <p role="alert">{error}</p>}
      {!items && !error && <p>Loading checks…</p>}
      {visible?.length === 0 && (
        <p>
          {items?.length
            ? "No fixes match this filter."
            : "No tracked issues in the saved checks."}
        </p>
      )}
      <ul className="divide-y divide-line">
        {visible?.map((i) => (
          <li
            key={i.key}
            className="flex flex-wrap items-center justify-between gap-3 py-4"
          >
            <div className="min-w-0 flex-1 basis-52">
              <p className="text-xs text-ink-2">
                {i.kind === "page" ? "Page scan" : "Site crawl"} · {date(i.at)}{" "}
                {i.returned && i.status === "open" && " · Reopened"}
              </p>
              <p className="my-1 font-semibold">{i.label}</p>
              <p className="text-ink-2">{i.url}</p>
              {i.status === "pending" && (
                <p className="mt-1 font-medium">Waiting for verification</p>
              )}
            </div>
            {i.status === "verified" || i.status === "unconfirmed" ? (
              <span className="font-medium">{states[i.status]}</span>
            ) : (
              <select
                aria-label={"Status for " + i.label + " on " + i.url}
                className={control}
                value={i.status}
                disabled={busy}
                onChange={(e) => update(i, e.target.value)}
              >
                {["open", "working", "pending"].map((k) => (
                  <option key={k} value={k}>
                    {states[k as keyof typeof states]}
                  </option>
                ))}
              </select>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
export default function Websites() {
  const [sites, setSites] = useState<Site[]>(),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [mode, setMode] = useState("all"),
    [selected, setSelected] = useState("");
  useEffect(() => {
    load<Site[]>("")
      .then((data) => {
        const id = new URLSearchParams(location.search).get("scan");
        setSites(data);
        if (id) {
          const target = data.find((s) => s.scan === id);
          if (target) {
            setSelected(id);
            setQuery(target.site);
          }
        }
      })
      .catch((e) => setError(e.message));
  }, []);
  const groups = new Map<string, Site[]>();
  for (const s of sites || []) {
    if (
      !(s.site + " " + s.brand)
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    )
      continue;
    if (
      (mode === "alerts" && !s.alerts) ||
      (mode === "off" && s.schedule) ||
      (mode === "on" && !s.schedule)
    )
      continue;
    const key = host(s.site);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(s);
  }
  return (
    <main className="min-h-screen bg-canvas text-sm text-ink [overflow-wrap:anywhere]">
      <div className="mx-auto max-w-5xl px-4 pb-20 pt-4 sm:px-8">
        <a className={link + " gap-2"} href="/workspace">
          <ArrowLeft size={16} />
          Workspace
        </a>
        <header className="mb-7 mt-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Websites</h1>
            <p className="mt-2 text-ink-2">
              Compare readiness, review alerts and track fixes across your
              sites.
            </p>
          </div>
          <a
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-4 font-semibold text-accent-fg"
            href="/workspace?new=1"
          >
            <Plus size={17} />
            Add website
          </a>
        </header>
        {error && <p role="alert">{error}</p>}
        {!sites && !error && <p>Loading websites…</p>}
        {sites &&
          (!sites.length ? (
            <p>Scan your first website to start tracking changes.</p>
          ) : (
            <>
              <div className="mb-6 flex flex-wrap gap-2">
                <input
                  type="search"
                  className={
                    control + " min-w-0 flex-1 basis-52 placeholder:text-ink-2"
                  }
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by website or brand"
                  aria-label="Search websites"
                />
                <select
                  aria-label="Filter websites"
                  className={control}
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                >
                  <option value="all">All websites</option>
                  <option value="alerts">Unread alerts</option>
                  <option value="on">Monitored</option>
                  <option value="off">No schedule</option>
                </select>
              </div>
              <p className="text-ink-2" role="status">
                {groups.size} of {new Set(sites.map((s) => host(s.site))).size}{" "}
                websites shown
              </p>
              {[...groups].map(([name, entries]) => (
                <section
                  key={name}
                  className="mt-5 overflow-hidden rounded-card border border-line bg-surface"
                >
                  <h2 className="flex items-center gap-2 border-b border-line px-4 py-4 text-lg font-semibold sm:px-6">
                    <Globe2 size={18} className="shrink-0 text-accent-ink" />
                    {name}
                  </h2>
                  {entries.map((s) => {
                    const base =
                      "/workspace?scan=" + encodeURIComponent(s.scan) + "&tab=";
                    const delta =
                      s.score !== null && s.previous !== null
                        ? s.score - s.previous
                        : null;
                    const open = selected === s.scan;
                    return (
                      <div
                        key={s.site}
                        className="border-b border-line last:border-0"
                      >
                        <div className="p-4 sm:p-6">
                          <div className="grid gap-4 md:grid-cols-[2fr_1fr_1.3fr]">
                            <div className="min-w-0">
                              <a
                                className="font-semibold hover:underline"
                                href={base + "overview"}
                              >
                                {s.site}{" "}
                                <ArrowUpRight className="inline" size={15} />
                              </a>
                              <p className="mt-1 text-ink-2">
                                {s.brand} · {date(s.at)}
                              </p>
                            </div>
                            <div>
                              <p className="text-ink-2">Readiness</p>
                              <strong className="text-xl tabular-nums">
                                {s.score ?? "Unavailable"}
                              </strong>{" "}
                              {delta !== null && (
                                <span>
                                  {delta > 0 ? "+" : ""}
                                  {delta} vs prior
                                </span>
                              )}
                            </div>
                            <div>
                              <p className="font-medium">
                                {s.schedule
                                  ? s.schedule.cadence +
                                    " · " +
                                    new Date(
                                      s.schedule.next_run_at,
                                    ).toLocaleDateString()
                                  : "No schedule"}
                              </p>
                              <p className="mt-1 text-ink-2">
                                {s.score !== null
                                  ? s.flags +
                                    (s.flags === 1
                                      ? " flagged check"
                                      : " flagged checks")
                                  : "Page unavailable"}{" "}
                                ·{" "}
                                {s.broken == null
                                  ? "No crawl"
                                  : s.broken +
                                    (s.broken === 1
                                      ? " broken link"
                                      : " broken links")}
                              </p>
                              {s.alerts > 0 && (
                                <a className={link} href={base + "overview"}>
                                  {s.alerts} unread{" "}
                                  {s.alerts === 1 ? "alert" : "alerts"}
                                </a>
                              )}
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
                            <button
                              className={control}
                              aria-expanded={open}
                              onClick={() => setSelected(open ? "" : s.scan)}
                            >
                              {open ? "Hide fixes" : "Track fixes"}
                            </button>
                            <a className={link} href={base + "plan"}>
                              Action plan
                            </a>
                            <a className={link} href={base + "trends"}>
                              Monitoring
                            </a>
                            <a className={link} href={base + "audit"}>
                              Site audit
                            </a>
                            <a
                              className={link}
                              href={
                                "/workspace?new=1&url=" +
                                encodeURIComponent(s.site)
                              }
                            >
                              Rescan
                            </a>
                          </div>
                        </div>
                        {open && <Queue site={s} />}
                      </div>
                    );
                  })}
                </section>
              ))}
            </>
          ))}
      </div>
    </main>
  );
}
