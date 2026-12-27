"use client";

import { Check, ChevronDown, Copy, ExternalLink, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  DataTable,
  type DataTableColumn,
  Drawer,
  EmptyState,
  type KpiTileProps,
  Meter,
  PageHeader,
  Segmented,
  StatusPill,
  pushToast,
} from "@/components/hud/ui";
import { SiteIcon } from "@/components/hud/ui/SiteIcon";
import { createOutreach, deleteOutreach, EXAMPLE_SCAN_ID, fetchOutreach, updateOutreach } from "@/lib/api";
import { visibilityState } from "@/lib/layers";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { OutreachStatus, OutreachTarget, ScanReport } from "@/types/aiseo";

type SourceCategory = "UGC" | "Directory" | "Editorial" | "Corporate";

const STATUS_OPTIONS: Array<{ id: OutreachStatus; label: string }> = [
  { id: "discovered", label: "Discovered" },
  { id: "pitched", label: "Pitched" },
  { id: "featured", label: "Featured" },
  { id: "ignored", label: "Ignored" },
];

function classifyDomain(domain: string): SourceCategory {
  const d = domain.toLowerCase();
  if (/(reddit|quora|ycombinator|stackoverflow|discord|slack|github)\./.test(d)) return "UGC";
  if (/(g2|capterra|trustpilot|getapp|softwareadvice|producthunt|alternativeto)\./.test(d)) return "Directory";
  if (/(forbes|techcrunch|techradar|pcmag|zdnet|wired|theverge|medium|substack|hubspot|zapier)\./.test(d)) {
    return "Editorial";
  }
  return "Corporate";
}

function buildCategoryPitch(
  category: SourceCategory,
  domain: string,
  url: string,
  brand: string,
  brandUrl: string,
): string {
  if (category === "UGC") {
    return `Hey — sharing context on ${brand} (${brandUrl}) for anyone comparing options in this ${domain} thread (${url}). Happy to answer technical or pricing questions directly.`;
  }
  if (category === "Directory") {
    return `Hi ${domain} team — we noticed ${url} is cited by AI search engines in our category. We'd like to claim and update the verified profile and pricing for ${brand} (${brandUrl}).`;
  }
  return `Hi — saw your ${domain} guide (${url}) is cited by AI search engines. Would love to share verified specs & pricing for ${brand} (${brandUrl}) for your next update.`;
}

function statusTone(s: OutreachStatus): "neutral" | "warning" | "success" | "error" {
  if (s === "featured") return "success";
  if (s === "pitched") return "warning";
  return "neutral";
}

function citationLabel(n: number) {
  return n === 1 ? "1 citation" : `${n} citations`;
}

/** Added by the user (or kept from simulated data): no real AI answer has cited it. */
function isManualTarget(t: OutreachTarget) {
  return t.source === "manual" || t.citation_count === 0;
}

export function OutreachBoard({ report }: { report: ScanReport }) {
  const user = useAiseoStore((s) => s.user);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);
  const setUpgradeModal = useAiseoStore((s) => s.setUpgradeModal);

  const [targets, setTargets] = useState<OutreachTarget[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<OutreachStatus | "all">("all");
  const [filterCategory, setFilterCategory] = useState<SourceCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [statusMenuId, setStatusMenuId] = useState<string | null>(null);
  const [activeTargetId, setActiveTargetId] = useState<string | null>(null);
  const [drawerNotes, setDrawerNotes] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // The example report shows sample rows; nothing on it can be changed.
  const isExample = report.id === EXAMPLE_SCAN_ID;
  const readOnlyToast = () =>
    pushToast("Example report is read-only. Run your own scan to track outreach.", { tone: "info" });

  const loadTargets = useCallback(async () => {
    setLoading(true);
    try {
      // The example report gets read-only sample rows from the sandbox endpoint.
      const data = await fetchOutreach(report.brand_name, report.id);
      const savedUrls = new Set(data.map((d) => d.url));
      const seen = new Set<string>(savedUrls);
      let brandHost = "";
      try {
        brandHost = new URL(report.url).hostname.replace(/^www\./i, "").toLowerCase();
      } catch {
        brandHost = "";
      }
      const isSameBrandHost = (url: string, domain: string) => {
        if (!brandHost) return false;
        const d = domain.replace(/^www\./i, "").toLowerCase();
        if (d === brandHost) return true;
        try {
          return new URL(url).hostname.replace(/^www\./i, "").toLowerCase() === brandHost;
        } catch {
          return false;
        }
      };

      const realProbes = report.visibility.prompt_results.filter((p) => p.mode !== "demo");
      const hasMeasured = visibilityState(report) === "measured" && realProbes.length > 0;
      const candidateSources = hasMeasured
        ? [...report.visibility.top_citation_urls, ...realProbes.flatMap((p) => p.cited_sources)]
        : [];
      const discovered = candidateSources.filter((src) => {
        if (!src.url || seen.has(src.url) || isSameBrandHost(src.url, src.domain)) return false;
        seen.add(src.url);
        return true;
      });

      const merged: OutreachTarget[] = [
        ...data,
        ...discovered.map((src, idx) => ({
          id: `sandbox-${idx}`,
          brand_name: report.brand_name,
          domain: src.domain,
          url: src.url,
          title: src.title,
          status: "discovered" as OutreachStatus,
          notes: "",
          citation_count: 1,
          last_scan_id: report.id,
          updated_at: report.created_at,
          source: "answers" as const,
        })),
      ];
      setTargets(merged);
    } finally {
      setLoading(false);
    }
  }, [report]);

  useEffect(() => {
    void loadTargets();
  }, [loadTargets]);

  const activeTarget = useMemo(
    () => targets.find((t) => t.id === activeTargetId) ?? null,
    [activeTargetId, targets],
  );

  useEffect(() => {
    setDrawerNotes(activeTarget?.notes ?? "");
  }, [activeTarget?.id, activeTarget?.notes]);

  const changeStatus = async (target: OutreachTarget, nextStatus: OutreachStatus) => {
    setStatusMenuId(null);
    if (isExample) {
      readOnlyToast();
      return;
    }
    const prevStatus = target.status;
    if (prevStatus === nextStatus) return;

    setTargets((prev) =>
      prev.map((t) => (t.id === target.id ? { ...t, status: nextStatus } : t)),
    );

    try {
      if (target.id.startsWith("sandbox-")) {
        const created = await createOutreach({
          brand_name: report.brand_name,
          url: target.url,
          title: target.title,
          status: nextStatus,
          notes: target.notes,
        });
        setTargets((prev) => prev.map((t) => (t.id === target.id ? created : t)));
      } else {
        const updated = await updateOutreach(target.id, { status: nextStatus });
        setTargets((prev) => prev.map((t) => (t.id === target.id ? updated : t)));
      }

      pushToast(`Marked ${target.domain} as ${nextStatus}`, {
        tone: "success",
        undoLabel: "Undo",
        onUndo: () => {
          void changeStatus({ ...target, status: nextStatus }, prevStatus);
        },
      });
    } catch {
      setTargets((prev) =>
        prev.map((t) => (t.id === target.id ? { ...t, status: prevStatus } : t)),
      );
      pushToast("Could not update outreach status", { tone: "error" });
    }
  };

  const handleSaveNotes = async () => {
    if (!activeTarget || isExample || activeTarget.id.startsWith("sandbox-")) return;
    if (drawerNotes === activeTarget.notes) return;
    try {
      const updated = await updateOutreach(activeTarget.id, { notes: drawerNotes });
      setTargets((prev) => prev.map((t) => (t.id === activeTarget.id ? updated : t)));
      pushToast("Notes saved", { tone: "success" });
    } catch {
      pushToast("Could not save notes", { tone: "error" });
    }
  };

  const handleDeleteTarget = async (target: OutreachTarget) => {
    if (isExample) {
      readOnlyToast();
      return;
    }
    if (target.id.startsWith("sandbox-")) {
      setTargets((prev) => prev.filter((t) => t.id !== target.id));
      setActiveTargetId(null);
      return;
    }
    try {
      await deleteOutreach(target.id);
      setTargets((prev) => prev.filter((t) => t.id !== target.id));
      setActiveTargetId(null);
      pushToast(`Removed ${target.domain}`, { tone: "info" });
    } catch {
      pushToast("Could not remove target", { tone: "error" });
    }
  };

  const handleAddTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUrl.trim()) return;
    try {
      const created = await createOutreach({
        brand_name: report.brand_name,
        url: newUrl.trim(),
        notes: newNotes.trim(),
        status: "discovered",
      });
      setTargets((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
      setNewUrl("");
      setNewNotes("");
      setAddOpen(false);
      pushToast(`Added ${created.domain}`, { tone: "success" });
    } catch {
      pushToast("Could not add outreach URL", { tone: "error" });
    }
  };

  const handleBulkStatus = async (status: OutreachStatus) => {
    if (isExample) {
      readOnlyToast();
      return;
    }
    const chosen = targets.filter((t) => selectedIds.has(t.id));
    for (const t of chosen) {
      await changeStatus(t, status);
    }
    setSelectedIds(new Set());
  };

  const handleExportCsv = () => {
    const chosen = targets.filter((t) => selectedIds.has(t.id));
    const header = "Domain,URL,Type,Citations,Status,Notes";
    const lines = chosen.map((t) =>
      [t.domain, t.url, classifyDomain(t.domain), t.citation_count, t.status, JSON.stringify(t.notes || "")].join(","),
    );
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.brand_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-outreach.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("Exported CSV", { tone: "success" });
  };

  const copyPitch = async (target: OutreachTarget) => {
    const pitch = buildCategoryPitch(
      classifyDomain(target.domain),
      target.domain,
      target.url,
      report.brand_name,
      report.url,
    );
    await navigator.clipboard.writeText(pitch);
    setCopiedId(target.id);
    pushToast("Pitch copied", { tone: "success" });
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  const visibleTargets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return targets.filter((t) => {
      if (filterStatus !== "all" && t.status !== filterStatus) return false;
      if (filterCategory !== "all" && classifyDomain(t.domain) !== filterCategory) return false;
      if (q && !t.domain.toLowerCase().includes(q) && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [filterCategory, filterStatus, search, targets]);

  const isOutreachLocked = !isExample && user?.plan_tier === "free";
  const maxCitations = Math.max(1, ...targets.map((t) => t.citation_count));
  const pitchedCount = targets.filter((t) => t.status === "pitched").length;
  const featuredCount = targets.filter((t) => t.status === "featured").length;
  // Only sources real AI answers cited can be the "top source"; manual rows have no citations.
  const topTarget = targets
    .filter((t) => !isManualTarget(t))
    .sort((a, b) => b.citation_count - a.citation_count)[0];
  const useCompactStrip = targets.length < 10;

  const kpis: KpiTileProps[] = useCompactStrip
    ? []
    : [
        { label: "Targets", value: targets.length },
        { label: "Pitched", value: pitchedCount },
        { label: "Featured", value: featuredCount, status: featuredCount > 0 ? "success" : undefined },
        {
          label: "Top source",
          value: topTarget ? topTarget.domain : "None",
          suffix: topTarget ? `· ${topTarget.citation_count}×` : undefined,
        },
      ];

  const allVisibleSelected =
    visibleTargets.length > 0 && visibleTargets.every((t) => selectedIds.has(t.id));

  const columns: Array<DataTableColumn<OutreachTarget>> = [
    {
      key: "select",
      header: "",
      srHeader: "Select",
      width: "44px",
      render: (t) => (
        <label
          onClick={(e) => e.stopPropagation()}
          className="flex h-8 w-8 cursor-pointer items-center justify-center"
        >
          <input
            type="checkbox"
            checked={selectedIds.has(t.id)}
            aria-label={`Select ${t.domain}`}
            onChange={(e) => {
              setSelectedIds((prev) => {
                const next = new Set(prev);
                if (e.target.checked) next.add(t.id);
                else next.delete(t.id);
                return next;
              });
            }}
            className="h-5 w-5 cursor-pointer rounded border-line accent-accent"
          />
        </label>
      ),
    },
    {
      key: "source",
      header: "Source",
      render: (t) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <SiteIcon domain={t.domain} size={16} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-mono text-body-sm font-medium text-ink">
              {t.domain}
            </div>
            {t.title && t.title !== t.domain && (
              <div className="max-w-[260px] truncate text-caption text-ink-2">{t.title}</div>
            )}
          </div>
          <a
            href={t.url}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            aria-label={`Open ${t.domain}`}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-neutral-subtle hover:text-ink"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      width: "110px",
      render: (t) => <StatusPill tone="neutral" icon={null}>{classifyDomain(t.domain)}</StatusPill>,
    },
    {
      key: "cited",
      header: "Cited in",
      width: "160px",
      render: (t) =>
        isManualTarget(t) ? (
          <span className="whitespace-nowrap text-body-sm text-muted">Added manually</span>
        ) : (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <div className="w-12 shrink-0">
              <Meter value={t.citation_count} max={maxCitations} showLost={false} tone="accent" />
            </div>
            <span className="text-body-sm tabular-nums text-ink-2 whitespace-nowrap">
              {citationLabel(t.citation_count)}
            </span>
          </div>
        ),
    },
    {
      key: "status",
      header: "Status",
      width: "145px",
      render: (t) => {
        const isMenuOpen = statusMenuId === t.id;
        return (
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setStatusMenuId(isMenuOpen ? null : t.id)}
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-control px-1 hover:bg-neutral-subtle"
            >
              <StatusPill tone={statusTone(t.status)}>
                {STATUS_OPTIONS.find((s) => s.id === t.status)?.label}
              </StatusPill>
              <ChevronDown className="h-3 w-3 text-muted" aria-hidden />
            </button>
            {isMenuOpen && (
              <div
                role="menu"
                onMouseLeave={() => setStatusMenuId(null)}
                className="absolute left-0 top-9 z-30 w-36 rounded-btn border border-line bg-surface p-1 shadow-quiet-lg"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitem"
                    onClick={() => void changeStatus(t, opt.id)}
                    className={`flex min-h-[32px] w-full items-center rounded-control px-2.5 text-left text-body-sm hover:bg-neutral-subtle ${
                      opt.id === t.status ? "bg-neutral-subtle font-medium text-ink" : "text-ink-2"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "",
      srHeader: "Actions",
      width: "132px",
      align: "right",
      render: (t) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void copyPitch(t);
          }}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-control border border-line bg-canvas px-2.5 text-caption text-ink whitespace-nowrap hover:bg-neutral-subtle"
        >
          {copiedId === t.id ? (
            <>
              <Check className="h-3.5 w-3.5 shrink-0 text-success-ink" aria-hidden />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
              <span>Copy pitch</span>
            </>
          )}
        </button>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Outreach"
        tooltip="Find publishers that AI answers cite. Record who you contacted and when to follow up."
        kpis={kpis}
        actions={
          <div className="relative">
            <button
              type="button"
              disabled={isExample || isOutreachLocked}
              title={
                isExample
                  ? "Example report is read-only — run your own scan to manage outreach"
                  : isOutreachLocked
                    ? "Citation Outreach is available on Starter and above"
                    : undefined
              }
              onClick={() => setAddOpen((v) => !v)}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-btn border border-line bg-surface px-3 py-1.5 text-body-sm font-medium text-ink hover:bg-neutral-subtle disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5 text-accent-ink" aria-hidden />
              <span>Add target</span>
            </button>
            {addOpen && (
              <form
                onSubmit={handleAddTarget}
                className="absolute right-0 top-10 z-30 w-80 space-y-3 rounded-card border border-line bg-surface p-4 shadow-quiet-lg"
              >
                <div className="text-body-sm font-semibold text-ink">Add outreach URL</div>
                <input
                  type="url"
                  required
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://g2.com/products/..."
                  className="h-9 w-full rounded-control border border-line bg-canvas px-3 text-body-sm text-ink placeholder:text-muted"
                />
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Optional note or contact"
                  className="h-9 w-full rounded-control border border-line bg-canvas px-3 text-body-sm text-ink placeholder:text-muted"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddOpen(false)}
                    className="min-h-[32px] rounded-control px-3 text-body-sm text-ink-2 hover:bg-neutral-subtle"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[32px] rounded-btn bg-accent-solid px-3 text-body-sm font-medium text-white hover:bg-accent-hover dark:text-accent-fg"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}
          </div>
        }
      />

      {/* Compact single-row stat strip when targets < 10 */}
      {useCompactStrip && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-card border border-line bg-surface px-4 py-3 text-body-sm">
          <span>
            <strong className="font-semibold tabular-nums text-ink">{targets.length}</strong>{" "}
            <span className="text-ink-2">{targets.length === 1 ? "target" : "targets"}</span>
          </span>
          <span>
            <strong className="font-semibold tabular-nums text-ink">{pitchedCount}</strong>{" "}
            <span className="text-ink-2">pitched</span>
          </span>
          <span>
            <strong className="font-semibold tabular-nums text-ink">{featuredCount}</strong>{" "}
            <span className="text-ink-2">featured</span>
          </span>
          {topTarget && (
            <span>
              <span className="text-ink-2">Top source: </span>
              <strong className="font-medium text-ink">{topTarget.domain}</strong>
              <span className="text-ink-2"> · {topTarget.citation_count}×</span>
            </span>
          )}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<OutreachStatus | "all">
          className="max-w-full flex-wrap"
          ariaLabel="Filter outreach by status"
          value={filterStatus}
          onChange={setFilterStatus}
          options={[
            { id: "all", label: "All", count: targets.length },
            ...STATUS_OPTIONS.map((s) => ({
              id: s.id,
              label: s.label,
              count: targets.filter((t) => t.status === s.id).length,
            })),
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by source type"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value as SourceCategory | "all")}
            className="h-8 rounded-btn border border-line bg-surface px-2.5 text-body-sm text-ink"
          >
            <option value="all">All types</option>
            <option value="UGC">UGC</option>
            <option value="Directory">Directory</option>
            <option value="Editorial">Editorial</option>
            <option value="Corporate">Corporate</option>
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-muted" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter domains…"
              aria-label="Filter outreach domains"
              className="h-8 w-44 rounded-btn border border-line bg-surface pl-8 pr-3 text-body-sm text-ink placeholder:text-muted"
            />
          </div>
        </div>
      </div>

      {/* Bulk bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-accent/30 bg-neutral-subtle px-4 py-2.5">
          <div className="flex items-center gap-2 text-body-sm text-ink">
            <label className="flex h-8 w-8 cursor-pointer items-center justify-center">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={(e) =>
                  setSelectedIds(
                    e.target.checked ? new Set(visibleTargets.map((t) => t.id)) : new Set(),
                  )
                }
                aria-label="Select all visible targets"
                className="h-5 w-5 rounded border-line accent-accent"
              />
            </label>
            <span className="font-medium">{selectedIds.size} selected</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleBulkStatus("pitched")}
              className="min-h-[32px] rounded-control border border-line bg-surface px-3 text-caption text-ink hover:bg-canvas"
            >
              Mark as pitched
            </button>
            <button
              type="button"
              onClick={() => void handleBulkStatus("ignored")}
              className="min-h-[32px] rounded-control border border-line bg-surface px-3 text-caption text-ink hover:bg-canvas"
            >
              Ignore
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[32px] rounded-control border border-line bg-surface px-3 text-caption text-ink hover:bg-canvas"
            >
              Export CSV
            </button>
          </div>
        </div>
      )}

      <DataTable<OutreachTarget>
        rows={visibleTargets}
        columns={columns}
        rowKey={(t) => t.id}
        loading={loading}
        selectedKey={activeTargetId}
        onSelectRow={(t) => setActiveTargetId(t.id)}
        emptyState={
          <EmptyState
            title={isOutreachLocked ? "Outreach is available on Starter" : "No outreach targets yet"}
            body={
              isExample
                ? "Example report is read-only. Run your own scan to track outreach targets."
                : isOutreachLocked
                  ? "Upgrade to Starter to collect cited third-party directories, track pitch status, and export outreach CSVs."
                  : visibilityState(report) === "measured"
                    ? "No third-party URLs matched this filter."
                    : "Simulated answers create no targets. Connect an engine to discover cited URLs."
            }
            ctaLabel={
              isExample
                ? "New scan"
                : isOutreachLocked
                  ? "Upgrade to Starter"
                  : visibilityState(report) === "measured"
                    ? "Add target"
                    : "Connect engine"
            }
            onCta={() =>
              isExample
                ? setScanModalOpen(true)
                : isOutreachLocked
                  ? setUpgradeModal({
                      open: true,
                      requiredPlan: "starter",
                      reason: "Citation Outreach is available on the Starter plan and above.",
                    })
                  : visibilityState(report) === "measured"
                    ? setAddOpen(true)
                    : setScanModalOpen(true, true)
            }
            showEngines={!isExample && !isOutreachLocked && visibilityState(report) !== "measured"}
            ghostPreview={
              <div className="space-y-2 text-left">
                {["g2.com", "reddit.com", "techradar.com"].map((d) => (
                  <div key={d} className="flex h-10 items-center justify-between rounded-control border border-line bg-canvas px-3 text-body-sm">
                    <span className="font-mono text-muted">{d}</span>
                    <span className="text-caption text-muted">Directory</span>
                  </div>
                ))}
              </div>
            }
          />
        }
      />

      <Drawer
        open={Boolean(activeTarget)}
        onClose={() => setActiveTargetId(null)}
        title={activeTarget?.domain ?? ""}
        subtitle={activeTarget?.title}
        headerBadge={
          activeTarget && (
            <>
              <StatusPill tone={statusTone(activeTarget.status)}>
                {STATUS_OPTIONS.find((s) => s.id === activeTarget.status)?.label}
              </StatusPill>
              <StatusPill tone="neutral" icon={null}>
                {isManualTarget(activeTarget) ? "Added manually" : citationLabel(activeTarget.citation_count)}
              </StatusPill>
            </>
          )
        }
        footer={
          activeTarget && (
            <>
              {!isExample && (
                <button
                  type="button"
                  onClick={() => void handleDeleteTarget(activeTarget)}
                  className="min-h-[36px] rounded-btn border border-line bg-canvas px-3 text-body-sm font-medium text-error-ink hover:bg-error-subtle"
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={() => void copyPitch(activeTarget)}
                className="min-h-[36px] rounded-btn border border-line bg-canvas px-3.5 text-body-sm font-medium text-ink hover:bg-neutral-subtle"
              >
                Copy pitch
              </button>
            </>
          )
        }
      >
        {activeTarget && (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="text-caption text-muted">Cited URL</div>
              <a
                href={activeTarget.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 break-all font-mono text-body-sm text-accent-ink hover:underline"
              >
                <span>{activeTarget.url}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
              </a>
            </div>

            <div className="space-y-1.5">
              <div className="text-caption text-muted">Pitch draft</div>
              <p className="rounded-card border border-line bg-canvas p-3 text-body-sm text-ink-2">
                {buildCategoryPitch(
                  classifyDomain(activeTarget.domain),
                  activeTarget.domain,
                  activeTarget.url,
                  report.brand_name,
                  report.url,
                )}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="outreach-notes" className="block text-caption text-muted">
                Notes
              </label>
              <textarea
                id="outreach-notes"
                rows={3}
                value={drawerNotes}
                onChange={(e) => setDrawerNotes(e.target.value)}
                onBlur={() => void handleSaveNotes()}
                readOnly={isExample}
                placeholder="Contact email, status update, or pitch date…"
                className="w-full rounded-control border border-line bg-canvas p-3 text-body-sm text-ink placeholder:text-muted"
              />
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
