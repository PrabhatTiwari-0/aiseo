"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Bell, CalendarClock } from "lucide-react";
import {
  authHeaders,
  createSchedule,
  deleteSchedule,
  type ScanSchedule,
} from "@/lib/api";
import type { ScanReport } from "@/types/aiseo";
import { useAiseoStore } from "@/store/useAiseoStore";

type Alert = {
  id: number;
  at: number;
  site: string;
  kind: string;
  scan_id: string;
  alert: string;
};
type Entry = Alert & {
  seen: number;
  source: string;
  summary: {
    score?: number | null;
    flags?: number;
    limited?: boolean;
    checked?: number;
    discovered?: number;
    broken?: number;
    limit?: number;
  };
};
const groups = {
  worse: "Regressions",
  new: "New findings",
  better: "Improved",
  changed: "Page details changed",
  remaining: "Still open",
  unknown: "Unverified",
};
type Results = {
  history: Entry[];
  before: number | null;
  after: number | null;
  changes: Record<
    keyof typeof groups,
    { label: string; detail: string }[]
  > | null;
};
const button =
  "min-h-11 rounded-lg border border-line px-3 py-2 font-medium hover:bg-neutral-subtle disabled:opacity-50";
const card =
  "min-w-0 space-y-4 rounded-card border border-line bg-surface p-4 text-sm sm:p-5 [overflow-wrap:anywhere]";
const date = (at: number) => new Date(at * 1000).toLocaleString();
function pageUrl(raw: string) {
  try {
    const u = new URL(raw);
    u.hash = "";
    return u.href;
  } catch {
    return raw;
  }
}
async function request(path: string, method = "GET") {
  const response = await fetch("/api/" + path, {
    method,
    headers: authHeaders(),
    cache: "no-store",
  });
  if (!response.ok) throw Error("Could not load monitoring data.");
  return response.json();
}

export function AlertInbox() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [warnings, setWarnings] = useState<ScanSchedule[]>([]);
  const [error, setError] = useState(false);
  const workspace = useAiseoStore((s) => s.setActiveWorkspace);
  useEffect(() => {
    let current = true;
    const refresh = () =>
      Promise.all([request("monitoring/alerts"), request("schedules")])
        .then(([list, rows]) => {
          if (current) {
            setAlerts(list);
            setWarnings(
              rows.filter(
                (s: ScanSchedule) =>
                  s.last_result &&
                  [
                    "check failed",
                    "quota reached",
                    "plan restricted",
                    "crawl failed",
                    "email failed",
                  ].includes(s.last_result),
              ),
            );
            setError(false);
          }
        })
        .catch(() => {
          if (current) setError(true);
        });
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <section className={card} aria-label="Monitoring alerts">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <Bell size={16} aria-hidden />
          {alerts.length
            ? alerts.length +
              (alerts.length === 1
                ? " unread site alert"
                : " unread site alerts")
            : "Monitoring"}
        </h2>
        <button
          className="inline-flex min-h-11 items-center gap-2 font-medium text-accent-ink"
          onClick={() => workspace("trends")}
        >
          Compare checks and set up monitoring{" "}
          <ArrowRight size={15} aria-hidden />
        </button>
      </div>
      {error && (
        <p role="alert">Could not update alerts. Refresh the page to retry.</p>
      )}
      {warnings.map((s) => (
        <p className="text-warning-ink" key={s.id}>
          Monitoring · {s.url} · {s.last_result}. Next attempt{" "}
          {new Date(s.next_run_at).toLocaleString()}.
        </p>
      ))}
      {alerts.length > 0 && (
        <ul className="max-h-60 divide-y divide-line overflow-auto">
          {alerts.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <a
                className="min-w-0 flex-1 basis-48 hover:underline"
                href={
                  "/workspace?scan=" +
                  encodeURIComponent(a.scan_id) +
                  "&tab=trends&kind=" +
                  a.kind +
                  "&after=" +
                  a.id
                }
              >
                <span className="block text-xs text-ink-2">
                  {a.site} · {date(a.at)}
                </span>
                <span className="text-warning-ink">
                  {a.kind === "page" ? "Page" : "Site crawl"} · {a.alert}
                </span>
              </a>
              <button
                className={button}
                onClick={async () => {
                  try {
                    await request("monitoring/alerts/" + a.id + "/seen", "PUT");
                    setAlerts((list) => list.filter((row) => row.id !== a.id));
                  } catch {
                    setError(true);
                  }
                }}
              >
                Mark read
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function summary(row: Entry) {
  const s = row.summary;
  return s.checked != null
    ? s.checked +
        " / " +
        s.discovered +
        " checked · " +
        s.broken +
        (s.broken === 1 ? " failed destination" : " failed destinations") +
        (s.limited ? " · Limited coverage" : "")
    : s.score == null
      ? "Page unavailable"
      : s.score +
        "/100 readiness · " +
        s.flags +
        (s.flags === 1 ? " flag" : " flags");
}

export function Monitoring({ report }: { report: ScanReport }) {
  const params = useSearchParams();
  const [kind, setKind] = useState(
    params.get("kind") === "crawl" ? "crawl" : "page",
  );
  const [pair, setPair] = useState({
    before: 0,
    after: Number(params.get("after")) || 0,
  });
  const [result, setResult] = useState<Results>();
  const [schedule, setSchedule] = useState<ScanSchedule>();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [include, setInclude] = useState(false);
  const workspace = useAiseoStore((s) => s.setActiveWorkspace);
  useEffect(() => {
    let active = true;
    setReady(false);
    request("schedules")
      .then((rows: ScanSchedule[]) => {
        if (!active) return;
        const current = rows.find(
          (s) => pageUrl(s.url) === pageUrl(report.url),
        );
        setError("");
        setSchedule(current);
        setInclude(current?.monitor_crawl === "yes");
        setReady(true);
      })
      .catch(() => {
        if (active) setError("Could not load the schedule. Refresh to retry.");
      });
    return () => {
      active = false;
    };
  }, [report.url, refresh]);
  useEffect(() => {
    let active = true;
    setLoadError(false);
    setResult(undefined);
    const query = new URLSearchParams({ kind });
    if (pair.before) query.set("before", String(pair.before));
    if (pair.after) query.set("after", String(pair.after));
    request("scans/" + encodeURIComponent(report.id) + "/changes?" + query)
      .then((r: Results) => {
        if (active) setResult(r);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [report.id, kind, pair, refresh]);
  async function update(action: "start" | "stop" | "scope") {
    setBusy(true);
    setError("");
    try {
      if (action === "start") {
        setSchedule(
          await createSchedule({
            brand_name: report.brand_name,
            url: report.url,
            cadence: "weekly",
            monitor_crawl: include,
          }),
        );
      } else if (schedule && action === "stop") {
        if (
          !confirm(
            "Stop monitoring this page and its scheduled emails? Saved reports will remain.",
          )
        )
          return;
        await deleteSchedule(schedule.id);
        setSchedule(undefined);
      } else if (schedule) {
        await request(
          "schedules/" +
            encodeURIComponent(schedule.id) +
            "/crawl?enabled=" +
            !include,
          "PUT",
        );
        setInclude(!include);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update monitoring.");
    } finally {
      setBusy(false);
    }
  }
  const history = result?.history ?? [];
  const before = history.find((r) => r.id === result?.before);
  const after = history.find((r) => r.id === result?.after);
  function downloadComparison() {
    if (!before || !after || !result?.changes) return;
    const lines = [
      "OpticGEO · " +
        (kind === "page" ? "Page comparison" : "Crawl comparison"),
      report.url,
      "",
      "Before · " + date(before.at) + " · " + summary(before),
      "After · " + date(after.at) + " · " + summary(after),
      "New findings may reflect increased coverage. Unverified items were not confirmed fixed.",
    ];
    for (const k of Object.keys(groups) as Array<keyof typeof groups>) {
      const rows = result.changes[k];
      lines.push("", groups[k] + " (" + rows.length + ")");
      for (const row of rows)
        lines.push("- " + row.label + (row.detail ? " · " + row.detail : ""));
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }),
    );
    a.download = "opticgeo-" + kind + "-changes.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const delta =
    before?.summary.score != null && after?.summary.score != null
      ? after.summary.score - before.summary.score
      : null;
  return (
    <>
      <section className={card} aria-label="Monitoring schedule">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <CalendarClock size={18} aria-hidden />
              {schedule?.cadence === "daily" ? "Daily" : "Weekly"} monitoring
            </h2>
            <p className="mt-1 text-ink-2">{report.url}</p>
          </div>
          <button
            disabled={!ready || busy}
            className={
              schedule
                ? button
                : "min-h-11 rounded-lg bg-accent px-4 font-semibold text-accent-fg disabled:opacity-50"
            }
            onClick={() => update(schedule ? "stop" : "start")}
          >
            {!ready
              ? "Checking schedule…"
              : schedule
                ? "Stop monitoring"
                : "Start weekly monitoring"}
          </button>
        </div>
        {schedule && (
          <div className="space-y-1 rounded-lg bg-canvas p-3" role="status">
            <p>
              Next check · {new Date(schedule.next_run_at).toLocaleString()}
            </p>
            {schedule.last_check && (
              <p>
                Last check · {new Date(schedule.last_check).toLocaleString()} ·{" "}
                {schedule.last_result}
              </p>
            )}
          </div>
        )}
        {schedule?.cadence !== "daily" && (
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-current"
              disabled={!ready || busy}
              checked={include}
              onChange={() =>
                schedule ? update("scope") : setInclude(!include)
              }
            />
            Include up to 25 site URLs and check internal links each week
          </label>
        )}
        <p className="text-ink-2">
          Each run uses one scan from your plan. Only monitor sites you’re
          authorized to check. Alerts appear in Overview. Weekly emails are
          optional in Settings when delivery is configured.
        </p>
        {error && (
          <p role="alert" className="text-error-ink">
            {error}
          </p>
        )}
      </section>
      <section className={card} aria-label="Before and after">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Before and after</h2>
          <div className="flex flex-wrap gap-2">
            {["page", "crawl"].map((k) => (
              <button
                key={k}
                aria-pressed={kind === k}
                className={
                  button +
                  " aria-pressed:border-accent aria-pressed:text-accent-ink"
                }
                onClick={() => {
                  setKind(k);
                  setPair({ before: 0, after: 0 });
                }}
              >
                {k === "page" ? "Page scans" : "Site crawls"}
              </button>
            ))}
          </div>
        </div>
        <p className="text-ink-2">
          Compare up to 26 recent checks of this exact address. Unchecked items
          stay unverified. New findings may come from wider coverage.
        </p>
        {loadError ? (
          <p role="alert">
            Comparison unavailable.{" "}
            <button
              className={button}
              onClick={() => {
                setPair({ before: 0, after: 0 });
                setRefresh((r) => r + 1);
              }}
            >
              Load latest
            </button>
          </p>
        ) : !result ? (
          <p role="status">Loading checks…</p>
        ) : (
          <>
            {history.length < 2 && (
              <p className="rounded-lg bg-canvas p-4">
                {history.length ? "Baseline saved. " : ""}
                {kind === "crawl"
                  ? "Complete two site crawls in Site audit to compare links and page issues."
                  : "Scan this address again or enable weekly monitoring to see changes."}
                {kind === "crawl" && (
                  <button
                    className={button + " ml-2"}
                    onClick={() => workspace("xray")}
                  >
                    Open site audit
                  </button>
                )}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["Before", before],
                  ["After", after],
                ] as const
              ).map(
                ([name, row]) =>
                  row && (
                    <div
                      key={name}
                      className="min-w-0 space-y-2 rounded-lg border border-line p-3"
                    >
                      <label className="block font-medium">
                        {history.length === 1 ? "Baseline" : name}
                        <select
                          className="mt-2 block min-h-11 w-full min-w-0 max-w-full rounded-lg border border-line bg-canvas px-2"
                          disabled={history.length < 2}
                          value={row.id}
                          onChange={(e) => {
                            const id = Number(e.target.value);
                            setPair(
                              name === "Before"
                                ? { before: id, after: after!.id }
                                : { before: 0, after: id },
                            );
                          }}
                        >
                          {history.map((r, i) => (
                            <option
                              key={r.id}
                              value={r.id}
                              disabled={
                                name === "Before" &&
                                i <= history.indexOf(after!)
                              }
                            >
                              {date(r.at)} · #{r.id}
                            </option>
                          ))}
                        </select>
                      </label>
                      <p className="font-medium">{summary(row)}</p>
                      <span className="text-xs capitalize text-ink-2">
                        {row.source}
                      </span>
                    </div>
                  ),
              )}
            </div>
            {after && !before && history.length > 1 && (
              <p>
                This is the earliest available check. Choose a later check to
                compare.
              </p>
            )}
            {result.changes && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button className={button} onClick={downloadComparison}>
                    Download comparison
                  </button>
                  {after && (
                    <a
                      href={
                        "/workspace?scan=" +
                        encodeURIComponent(after.scan_id) +
                        "&tab=plan"
                      }
                      className="inline-flex min-h-11 items-center gap-2 text-accent-ink"
                    >
                      Open scan’s action plan{" "}
                      <ArrowRight size={15} aria-hidden />
                    </a>
                  )}
                </div>
                {delta !== null && (
                  <p className="font-semibold">
                    Readiness {delta > 0 ? "+" : ""}
                    {delta} points
                  </p>
                )}
                {kind === "crawl" && (
                  <p className="text-ink-2">
                    Speed changes flag responses that cross one second by at
                    least 300 ms. Repeat the check to confirm.
                  </p>
                )}
                <div className="divide-y divide-line">
                  {(Object.keys(groups) as Array<keyof typeof groups>).map(
                    (k) => {
                      const list = result.changes![k];
                      if (!list.length && k === "changed") return null;
                      return (
                        <details
                          key={k}
                          open={
                            (k === "worse" ||
                              (k === "new" && !result.changes!.worse.length)) &&
                            !!list.length
                          }
                          className="py-3"
                        >
                          <summary
                            className={
                              "cursor-pointer font-medium " +
                              (list.length
                                ? k === "worse"
                                  ? "text-error-ink"
                                  : k === "better"
                                    ? "text-success-ink"
                                    : k === "new"
                                      ? "text-warning-ink"
                                      : ""
                                : "text-ink-2")
                            }
                          >
                            {groups[k]} · {list.length}
                          </summary>
                          <ul
                            aria-label={groups[k]}
                            tabIndex={list.length ? 0 : undefined}
                            className="mt-2 max-h-72 space-y-2 overflow-auto focus-visible:outline-accent"
                          >
                            {list.map((item, i) => (
                              <li key={i} className="rounded-lg bg-canvas p-3">
                                {item.label}
                                <span className="block text-ink-2">
                                  {item.detail}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      );
                    },
                  )}
                </div>
              </>
            )}
            <button
              className={button}
              onClick={() => {
                setPair({ before: 0, after: 0 });
                setRefresh((r) => r + 1);
              }}
            >
              Refresh latest checks
            </button>
          </>
        )}
      </section>
    </>
  );
}
