"use client";

import { SiteHealth } from "./SiteHealth";

import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  Meter,
  PageHeader,
  SkeletonTableRows,
  StatusPill,
  pushToast,
} from "@/components/hud/ui";
import { useScan } from "@/hooks/useScan";
import { fetchActionPlan, fetchHistory, fetchScanWithGraph, setActionDone, verifyActions } from "@/lib/api";
import { actionGain, LAYER_META, visibilityState } from "@/lib/layers";
import { buildZipBlob } from "@/lib/zip";
import { useAiseoStore } from "@/store/useAiseoStore";
import type {
  ActionCategory,
  ActionItem,
  ActionPlan,
  FixKey,
  ScanReport,
  VerifyResponse,
} from "@/types/aiseo";

const FIX_TAB_LABELS: Record<FixKey, { tab: string; filename: string }> = {
  llms_txt: { tab: "llms.txt", filename: "llms.txt" },
  robots_txt_snippet: { tab: "robots.txt", filename: "robots.txt" },
  json_ld_organization: { tab: "Organization", filename: "organization-jsonld.html" },
  json_ld_product_or_app: { tab: "Product", filename: "product-jsonld.html" },
  json_ld_faq: { tab: "FAQPage", filename: "faq-jsonld.html" },
  answer_first_rewrites: { tab: "Rewrites", filename: "answer-first-rewrites.md" },
};

function fixKeyContent(key: FixKey, report: ScanReport): string {
  if (key === "answer_first_rewrites") {
    return report.fixes.answer_first_rewrites
      .map((r) => `## ${r.suggested_h2}\n\n${r.suggested_answer}`)
      .join("\n\n");
  }
  return report.fixes[key] ?? "";
}

function StatusBadge({ item }: { item: ActionItem }) {
  if (item.status === "verified") return <StatusPill tone="success">Verified</StatusPill>;
  if (item.status === "improved") return <StatusPill tone="warning">Improved</StatusPill>;
  if (item.status === "done") return <StatusPill tone="neutral">Shipped</StatusPill>;
  return <StatusPill tone="neutral" icon={null}>To do</StatusPill>;
}

function CodeTabPanel({ item, report }: { item: ActionItem; report: ScanReport }) {
  const keys = item.fix_keys.length > 0 ? item.fix_keys : [];
  const [activeKey, setActiveKey] = useState<FixKey | null>(keys[0] ?? null);
  const [copied, setCopied] = useState(false);

  const selectedKey = activeKey && keys.includes(activeKey) ? activeKey : keys[0];
  if (!selectedKey) return null;

  const code = fixKeyContent(selectedKey, report);
  const notes = report.fixes.notes?.[selectedKey] ?? [];
  const meta = FIX_TAB_LABELS[selectedKey];

  const handleCopy = async () => {
    if (!code.trim()) return;
    await navigator.clipboard.writeText(code);
    setCopied(true);
    pushToast(`Copied ${meta.tab}`, { tone: "success" });
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleDownload = () => {
    if (!code.trim()) return;
    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = meta.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="overflow-hidden rounded-card border border-line bg-canvas">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3 py-2">
        <div className="flex flex-wrap gap-1" role="tablist">
          {keys.map((k) => {
            const active = k === selectedKey;
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveKey(k)}
                className={`min-h-[32px] rounded-control px-2.5 text-caption transition-colors ${
                  active
                    ? "bg-neutral-subtle font-medium text-ink"
                    : "text-ink-2 hover:text-ink"
                }`}
              >
                {FIX_TAB_LABELS[k].tab}
              </button>
            );
          })}
        </div>
        {code.trim() && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-control border border-line bg-canvas px-2.5 text-caption text-ink hover:bg-neutral-subtle"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-success-ink" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              aria-label={`Download ${meta.filename}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-control border border-line bg-canvas text-ink-2 hover:bg-neutral-subtle hover:text-ink"
            >
              <Download className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        )}
      </div>

      {selectedKey === "answer_first_rewrites" && report.fixes.answer_first_rewrites.length > 0 ? (
        <div className="divide-y divide-line p-3">
          {report.fixes.answer_first_rewrites.map((rw) => (
            <div key={rw.suggested_h2} className="py-2.5 first:pt-0 last:pb-0">
              <div className="text-body font-medium text-ink">{rw.suggested_h2}</div>
              <p className="mt-1 text-body-sm text-ink-2">{rw.suggested_answer}</p>
            </div>
          ))}
        </div>
      ) : code.trim() ? (
        <pre className="max-h-72 overflow-auto p-3.5 pr-5 font-mono text-body-sm text-ink">
          {code}
        </pre>
      ) : (
        <div className="p-3.5 text-body-sm text-ink-2">
          No snippet needed for this page.
        </div>
      )}

      {notes.length > 0 && (
        <ul className="border-t border-line bg-subtle px-3.5 py-2.5 text-caption text-ink-2 space-y-1">
          {notes.map((n, idx) => (
            <li key={idx}>• {n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ActionPlanSection({ report }: { report: ScanReport }) {
  const isScanning = useAiseoStore((s) => s.isScanning);
  const [focusRequest, setFocusRequest] = useState(0);
  const requestedFixItem = useAiseoStore((s) => s.requestedFixItem);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);
  const { runScan } = useScan();
  const rowRefs = useRef<Partial<Record<ActionCategory, HTMLDivElement | null>>>({});

  const [plan, setPlan] = useState<ActionPlan | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<ActionCategory>>(new Set());
  const [planned, setPlanned] = useState<Set<ActionCategory>>(new Set());
  const [focusedCategory, setFocusedCategory] = useState<ActionCategory | null>(null);
  const [freshVerified, setFreshVerified] = useState<Set<ActionCategory>>(new Set());
  const [rowFailures, setRowFailures] = useState<Partial<Record<ActionCategory, string>>>({});

  useEffect(() => {
    let cancelled = false;
    setPlan(null);
    setLoadError(null);
    setExpanded(new Set()); // Collapsed by default per spec §4.4
    setFreshVerified(new Set());
    setRowFailures({});

    fetchActionPlan(report.id)
      .then((p) => {
        if (cancelled) return;
        setPlan(p);
        setPlanned(new Set());
        setFocusedCategory(p.items[0]?.category ?? null);
      })
      .catch((err) => !cancelled && setLoadError(err instanceof Error ? err.message : "Failed to load"));
    return () => {
      cancelled = true;
    };
  }, [report.id]);

  const visMeasured = visibilityState(report) === "measured";
  const items = useMemo(() => plan?.items ?? [], [plan]);

  // Expand & scroll to deep-linked fix item (?tab=fixes&item=<category>).
  useEffect(() => {
    if (!requestedFixItem || items.length === 0) return;
    if (!items.some((it) => it.category === requestedFixItem)) return;
    setFocusedCategory(requestedFixItem);
    setExpanded((prev) => {
      if (prev.has(requestedFixItem)) return prev;
      const next = new Set(prev);
      next.add(requestedFixItem);
      return next;
    });
    const frame = window.requestAnimationFrame(() => {
      rowRefs.current[requestedFixItem]?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [items, requestedFixItem, focusRequest]);
  // One scale for every gain bar, so bar lengths can be compared (+25 longer than +15).
  const maxGain = useMemo(
    () => Math.max(1, ...items.map((it) => actionGain(it, visMeasured))),
    [items, visMeasured],
  );

  const setBusyFor = (key: string, on: boolean) =>
    setBusy((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const toggleExpanded = (cat: ActionCategory) => {
    setFocusedCategory(cat);
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const togglePlanned = (cat: ActionCategory) => {
    setPlanned((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const toggleDone = async (item: ActionItem) => {
    if (!plan?.can_verify) return;
    const prevPlan = plan;
    const nextDone = !item.done;
    setPlan({
      ...plan,
      items: plan.items.map((it) =>
        it.category === item.category
          ? { ...it, done: nextDone, status: nextDone ? "done" : "todo" }
          : it,
      ),
    });
    try {
      setPlan(await setActionDone(report.id, item.category, nextDone));
    } catch {
      setPlan(prevPlan);
      pushToast("Could not update fix status", { tone: "error" });
    }
  };

  const handleVerifyResult = useCallback(
    (resp: VerifyResponse) => {
      setPlan(resp.plan);
      if (resp.fetch_error) {
        pushToast(`Could not reach site (${resp.fetch_error})`, { tone: "error" });
        return;
      }

      const newlyVerified: ActionCategory[] = [];
      const nextFailures: Partial<Record<ActionCategory, string>> = {};
      let pointsGained = 0;

      for (const r of resp.results) {
        const gained = Math.max(0, r.after.earned - r.before);
        pointsGained += gained;
        if (r.after.earned >= r.after.max_points) {
          newlyVerified.push(r.category);
        } else if (gained === 0) {
          nextFailures[r.category] = r.after.summary;
        }
      }

      setRowFailures((prev) => {
        const merged = { ...prev, ...nextFailures };
        for (const c of newlyVerified) delete merged[c];
        return merged;
      });

      if (newlyVerified.length > 0) {
        setFreshVerified(new Set(newlyVerified));
        window.setTimeout(() => setFreshVerified(new Set()), 1000);
        const firstShort = LAYER_META[newlyVerified[0]].short;
        pushToast(
          pointsGained > 0
            ? `${firstShort} found · +${pointsGained} readiness`
            : `${firstShort} verified`,
          { tone: "success" },
        );
      } else if (pointsGained > 0) {
        pushToast(`Improved live · +${pointsGained} readiness`, { tone: "success" });
      } else if (resp.results.length > 0) {
        pushToast("No new live changes detected yet", { tone: "info" });
      }
    },
    [],
  );

  const verify = useCallback(
    async (categories?: ActionCategory[]) => {
      const key = categories?.length === 1 ? categories[0] : "all";
      setBusyFor(key, true);
      try {
        handleVerifyResult(await verifyActions(report.id, categories));
      } catch (err) {
        pushToast(err instanceof Error ? err.message : "Verification failed", { tone: "error" });
      } finally {
        setBusyFor(key, false);
      }
    },
    [handleVerifyResult, report.id],
  );

  const copyPrimaryCode = useCallback(
    async (item: ActionItem) => {
      const firstKey = item.fix_keys[0];
      if (!firstKey) return;
      const content = fixKeyContent(firstKey, report);
      if (!content.trim()) {
        toggleExpanded(item.category);
        return;
      }
      await navigator.clipboard.writeText(content);
      pushToast(`Copied ${FIX_TAB_LABELS[firstKey].tab}`, { tone: "success" });
    },
    [report],
  );

  useEffect(() => {
    if (items.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const idx = focusedCategory ? items.findIndex((i) => i.category === focusedCategory) : 0;
      const current = items[idx] ?? items[0];
      if (e.key === "j") {
        e.preventDefault();
        setFocusedCategory(items[Math.min(items.length - 1, idx + 1)].category);
      } else if (e.key === "k") {
        e.preventDefault();
        setFocusedCategory(items[Math.max(0, idx - 1)].category);
      } else if (e.key === "Enter" && current) {
        e.preventDefault();
        toggleExpanded(current.category);
      } else if (e.key === "Escape") {
        setExpanded(new Set());
      } else if (e.key === "v" && current && plan?.can_verify) {
        e.preventDefault();
        void verify([current.category]);
      } else if (e.key === "c" && current) {
        e.preventDefault();
        void copyPrimaryCode(current);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [copyPrimaryCode, focusedCategory, items, plan?.can_verify, verify]);

  const handleDownloadZip = () => {
    const entries: Array<{ name: string; content: string }> = [];
    for (const key of Object.keys(FIX_TAB_LABELS) as FixKey[]) {
      const content = fixKeyContent(key, report);
      if (content.trim()) {
        entries.push({ name: FIX_TAB_LABELS[key].filename, content });
      }
    }
    if (entries.length === 0) {
      pushToast("No generated fix files in this scan", { tone: "info" });
      return;
    }
    const blob = buildZipBlob(entries);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.brand_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-fixes.zip`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("Downloaded fixes bundle (.zip)", { tone: "success" });
  };

  const rescan = () => {
    const engines = report.visibility.engines_used.filter(
      (e): e is "gemini" | "perplexity" | "openai" => e !== "demo",
    );
    const prompts = Array.from(new Set(report.visibility.prompt_results.map((p) => p.prompt))).slice(0, 10);
    void runScan({
      url: report.url,
      brand_name: report.brand_name,
      industry: report.industry,
      competitors: report.competitors,
      prompts,
      engines: engines.length ? engines : ["gemini"],
      check_js_diff: false,
      use_cache: false,
      gemini_api_key: null,
      perplexity_api_key: null,
      openai_api_key: null,
      allow_demo_fallback: true,
    });
  };

  const verifiedCount = items.filter((i) => i.status === "verified").length;
  const openCount = items.filter((i) => i.status !== "verified").length;
  const plannedItems = items.filter((i) => planned.has(i.category) && i.status !== "verified");
  const plannedReadinessGain = plannedItems.reduce((s, i) => s + i.readiness_points, 0);
  const currentScore = plan ? plan.verified_readiness_score : report.technical_audit.readiness_score;
  const projectedScore = Math.min(100, currentScore + plannedReadinessGain);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Action plan"
        tooltip="Choose a priority, publish the change, then check it again."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadZip}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-btn border border-line bg-surface px-3 py-1.5 text-body-sm font-medium text-ink transition-colors hover:bg-neutral-subtle"
            >
              <Download className="h-3.5 w-3.5 text-ink-2" aria-hidden />
              <span>Download all (.zip)</span>
            </button>
            {plan && (
              <button
                type="button"
                onClick={() => void verify()}
                disabled={!plan.can_verify || busy.has("all") || openCount === 0}
                title={plan.can_verify ? "Re-check every fix live" : "Run a scan of your own site to use Verify"}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-btn bg-accent-solid px-3.5 py-1.5 text-body-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 dark:text-accent-fg"
              >
                {busy.has("all") ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                )}
                <span>Verify all</span>
              </button>
            )}
            {plan?.can_verify && (
              <button
                type="button"
                onClick={rescan}
                disabled={isScanning}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-btn border border-line bg-surface px-3 py-1.5 text-body-sm font-medium text-ink transition-colors hover:bg-neutral-subtle disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5 text-ink-2" aria-hidden />
                <span>Re-scan</span>
              </button>
            )}
          </div>
        }
      />

      <SiteHealth key={report.id} report={report} items={items} plan onFocusFix={() => setFocusRequest(n => n + 1)} loading={!plan && !loadError} failed={!!loadError} />

      {loadError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-error/30 bg-error-subtle p-4 text-body-sm text-error-ink" role="alert">
          <span>Couldn&apos;t load the action plan: {loadError}</span>
          <button
            type="button"
            onClick={async () => {
              try {
                const list = await fetchHistory();
                if (list[0]) {
                  const data = await fetchScanWithGraph(list[0].id);
                  setReportAndGraph(data.report, data.graph);
                }
              } catch {
                pushToast("Could not load latest scan", { tone: "error" });
              }
            }}
            className="min-h-[32px] rounded-btn border border-line bg-surface px-3 text-body-sm font-medium text-ink hover:bg-neutral-subtle"
          >
            Open latest scan
          </button>
        </div>
      ) : !plan ? (
        <SkeletonTableRows rows={5} />
      ) : (
        <>
          {/* Projected score header: the readiness number appears once, as "now → projected". */}
          <section className="flex flex-wrap items-end justify-between gap-6 rounded-card border border-line bg-surface p-5">
            <div className="min-w-[240px] flex-1">
              <div className="text-caption text-muted">Site readiness</div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="font-mono text-kpi tabular-nums text-ink">
                  {plannedItems.length > 0 ? `${currentScore} → ${projectedScore}` : currentScore}
                </span>
                <span className="text-body-sm text-ink-2">
                  {plannedItems.length > 0
                    ? `if you ship ${plannedItems.length} fix${plannedItems.length === 1 ? "" : "es"}`
                    : "Select a fix to preview your score"}
                </span>
              </div>
              <div
                className="relative mt-3 h-2 max-w-md overflow-hidden rounded-full bg-subtle"
                role="img"
                aria-label={`Readiness ${currentScore} now, projected ${projectedScore} of 100`}
              >
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-success/35"
                  style={{ width: `${projectedScore}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-accent-solid"
                  style={{ width: `${currentScore}%` }}
                />
              </div>
            </div>

            <div>
              <div className="text-caption text-muted">Fixes verified</div>
              <div className="mt-0.5 font-sans text-kpi font-semibold tabular-nums text-ink">
                {verifiedCount} of {items.length}
              </div>
            </div>
          </section>

          <h2 className="text-lg font-semibold">Readiness fixes and verification</h2>
          <p className="text-body-sm text-ink-2">Select fixes to estimate your score. Verification applies to readiness fixes only. Rerun the site crawl to refresh link and markup findings.</p>
          {/* Linear-style collapsible fix rows (single grid template on desktop, two-line list on mobile) */}
          <section className="overflow-hidden rounded-card border border-line bg-surface">
            <div className="hidden md:grid md:grid-cols-[56px_minmax(0,1fr)_104px_116px_190px_84px] md:items-center md:gap-3 border-b border-line px-4 py-2.5 text-caption text-muted">
              <span title="Ticked fixes count toward the projected score above">In plan</span>
              <span>Fix</span>
              <span>Effort</span>
              <span>Gain</span>
              <span>Status</span>
              <span className="sr-only">Actions</span>
            </div>

            <div className="divide-y divide-line">
              {items.map((item) => {
                const isOpen = expanded.has(item.category);
                const isPlanned = planned.has(item.category);
                const isBusy = busy.has(item.category);
                const isFresh = freshVerified.has(item.category);
                const isFocused = focusedCategory === item.category;
                const gain = actionGain(item, visMeasured);
                const failReason = rowFailures[item.category];

                return (
                  <div
                    key={item.category}
                    ref={(el) => {
                      rowRefs.current[item.category] = el;
                    }}
                    className={`transition-colors duration-700 ${
                      isFresh
                        ? "bg-success-subtle"
                        : isFocused
                          ? "bg-neutral-subtle/40 shadow-[inset_2px_0_0_var(--accent)]"
                          : ""
                    }`}
                  >
                    <div className="group flex flex-col gap-2 px-3 py-2.5 md:grid md:min-h-[52px] md:grid-cols-[56px_minmax(0,1fr)_104px_116px_190px_84px] md:items-center md:gap-3 md:px-4 md:py-2">
                      {/* Line 1 on phone / Col 1-2 on desktop: Checkbox + Title */}
                      <div className="flex min-w-0 items-center gap-2 md:contents">
                        <label className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center">
                          <input
                            type="checkbox"
                            checked={isPlanned}
                            disabled={item.status === "verified"}
                            onChange={() => togglePlanned(item.category)}
                            aria-label={`Include ${item.title} in projection`}
                            className="h-5 w-5 cursor-pointer rounded border-line accent-accent disabled:cursor-not-allowed disabled:opacity-40"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => toggleExpanded(item.category)}
                          className="flex min-h-[36px] min-w-0 flex-1 items-center text-left"
                        >
                          <span className="line-clamp-2 text-body font-medium text-ink md:truncate">
                            {item.title}
                          </span>
                        </button>
                      </div>

                      {/* Line 2 on phone / Col 3-6 on desktop */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pl-10 md:contents md:pl-0">
                        <div className="flex items-center gap-2 md:contents">
                          <div>
                            <span className="inline-flex min-h-[22px] items-center rounded-control bg-neutral-subtle px-2 py-0.5 text-caption text-ink-2 whitespace-nowrap">
                              {item.effort}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="w-8 font-mono text-body-sm font-medium tabular-nums text-success-ink whitespace-nowrap">
                              +{gain}
                            </span>
                            <div className="hidden w-14 sm:block">
                              <Meter value={gain} max={maxGain} showLost={false} tone="accent" />
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {item.status === "verified" ? (
                              <StatusPill tone="success">Verified</StatusPill>
                            ) : !plan.can_verify ? (
                              <StatusBadge item={item} />
                            ) : (
                              <>
                                {failReason ? (
                                  <StatusPill tone="error">Not yet</StatusPill>
                                ) : item.status !== "todo" ? (
                                  <StatusBadge item={item} />
                                ) : null}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void verify([item.category])}
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-control border border-line bg-canvas px-2.5 text-caption font-medium text-ink hover:bg-neutral-subtle disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                                  ) : (
                                    <span>{failReason || item.status === "improved" ? "Verify again" : "Verify"}</span>
                                  )}
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-1.5">
                          {item.fix_keys[0] && (
                            <button
                              type="button"
                              onClick={() => void copyPrimaryCode(item)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-control border border-line bg-canvas px-2.5 text-caption text-ink-2 transition-opacity hover:bg-neutral-subtle hover:text-ink whitespace-nowrap md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                            >
                              <Copy className="h-3 w-3" aria-hidden />
                              <span>Copy</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleExpanded(item.category)}
                            aria-label={isOpen ? "Collapse fix details" : "Expand fix details"}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-control text-muted hover:bg-neutral-subtle hover:text-ink"
                          >
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4" aria-hidden />
                            ) : (
                              <ChevronRight className="h-4 w-4" aria-hidden />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {failReason && (
                      <div className="px-4 pb-2.5 pl-12 text-caption text-warning-ink">
                        {failReason}
                      </div>
                    )}

                    {isOpen && (
                      <div className="grid gap-5 border-t border-line bg-subtle/40 p-4 lg:grid-cols-12">
                        <div className={`space-y-3 ${item.fix_keys.length > 0 ? "lg:col-span-5" : "lg:col-span-12"}`}>
                          <div className="text-caption text-muted">Steps</div>
                          <ol className="list-decimal space-y-1.5 pl-5 text-body-sm text-ink">
                            {item.steps.map((step) => (
                              <li key={step}>{step}</li>
                            ))}
                          </ol>
                          {plan.can_verify && item.status !== "verified" && (
                            <button
                              type="button"
                              onClick={() => void toggleDone(item)}
                              className="inline-flex min-h-[32px] items-center rounded-control border border-line bg-surface px-3 text-caption text-ink-2 hover:text-ink"
                            >
                              {item.done ? "Unmark shipped" : "Mark as shipped"}
                            </button>
                          )}
                        </div>
                        {item.fix_keys.length > 0 && (
                          <div className="lg:col-span-7">
                            <CodeTabPanel item={item} report={report} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
