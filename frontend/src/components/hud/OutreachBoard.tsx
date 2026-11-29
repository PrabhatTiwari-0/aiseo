"use client";

import { Check, Copy, ExternalLink, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { createOutreach, fetchOutreach, updateOutreach } from "@/lib/api";
import type { OutreachStatus, OutreachTarget, ScanReport } from "@/types/aiseo";

const STATUS_COLUMNS: Array<{ id: OutreachStatus; label: string }> = [
  { id: "discovered", label: "Discovered" },
  { id: "pitched", label: "Pitched" },
  { id: "featured", label: "Featured" },
  { id: "ignored", label: "Ignored" },
];

export function OutreachBoard({ report }: { report: ScanReport }) {
  const [targets, setTargets] = useState<OutreachTarget[]>([]);
  const [filterStatus, setFilterStatus] = useState<OutreachStatus | "all">("all");
  const [newUrl, setNewUrl] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadTargets = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchOutreach(report.brand_name);
      const savedUrls = new Set(data.map((d) => d.url));
      const seen = new Set<string>(savedUrls);
      const discovered = [
        ...report.visibility.top_citation_urls,
        ...report.visibility.prompt_results.flatMap((p) => p.cited_sources),
      ].filter((src) => {
        if (!src.url || seen.has(src.url)) return false;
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
        })),
      ];
      setTargets(merged);
    } finally {
      setLoading(false);
    }
  }, [report]);

  useEffect(() => {
    loadTargets();
  }, [loadTargets]);

  const handleStatusChange = async (target: OutreachTarget, status: OutreachStatus) => {
    if (target.id.startsWith("sandbox-")) {
      const created = await createOutreach({
        brand_name: report.brand_name,
        url: target.url,
        title: target.title,
        status,
        notes: target.notes,
      });
      setTargets((prev) => prev.map((t) => (t.id === target.id ? created : t)));
      return;
    }
    const updated = await updateOutreach(target.id, { status });
    setTargets((prev) => prev.map((t) => (t.id === target.id ? updated : t)));
  };

  const handleNotesBlur = async (target: OutreachTarget, notes: string) => {
    if (notes === target.notes || target.id.startsWith("sandbox-")) return;
    const updated = await updateOutreach(target.id, { notes });
    setTargets((prev) => prev.map((t) => (t.id === target.id ? updated : t)));
  };

  const handleAddTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUrl.trim()) return;
    const created = await createOutreach({
      brand_name: report.brand_name,
      url: newUrl.trim(),
      notes: newNotes.trim(),
      status: "discovered",
    });
    setTargets((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
    setNewUrl("");
    setNewNotes("");
  };

  const visibleTargets =
    filterStatus === "all" ? targets : targets.filter((t) => t.status === filterStatus);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-accent">
            Off-Site Citation Seeding CRM
          </div>
          <h2 className="mt-1 text-lg font-semibold text-ink">
            Citation Outreach — {report.brand_name}
          </h2>
          <p className="text-[13px] text-ink-2">
            Third-party URLs cited by AI engines when answering buyer prompts. Pitch these publishers and threads to win consensus.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilterStatus("all")}
            className={`rounded-[6px] border px-2.5 py-1 text-xs font-medium transition-colors ${
              filterStatus === "all"
                ? "border-accent bg-accent/10 text-ink"
                : "border-line bg-surface text-ink-2 hover:text-ink"
            }`}
          >
            All ({targets.length})
          </button>
          {STATUS_COLUMNS.map((col) => {
            const count = targets.filter((t) => t.status === col.id).length;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => setFilterStatus(col.id)}
                className={`rounded-[6px] border px-2.5 py-1 text-xs font-medium transition-colors ${
                  filterStatus === col.id
                    ? "border-accent bg-accent/10 text-ink"
                    : "border-line bg-surface text-ink-2 hover:text-ink"
                }`}
              >
                {col.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={handleAddTarget}
        className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line bg-surface p-3"
      >
        <Input
          type="url"
          required
          value={newUrl}
          onChange={(e) => setNewUrl(e.target.value)}
          placeholder="Add custom listicle, Reddit thread, or G2 URL (https://...)"
          className="min-w-[240px] flex-1"
        />
        <Input
          type="text"
          value={newNotes}
          onChange={(e) => setNewNotes(e.target.value)}
          placeholder="Outreach angle / editor contact note..."
          className="min-w-[200px] flex-1"
        />
        <Button type="submit" size="md">
          <Plus className="h-3.5 w-3.5" />
          <span>Add Target</span>
        </Button>
      </form>

      {loading ? (
        <div className="text-xs text-muted">Loading citation targets...</div>
      ) : visibleTargets.length === 0 ? (
        <div className="rounded-[10px] border border-line bg-surface p-8 text-center text-xs text-ink-2">
          No outreach targets in this stage yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleTargets.map((target) => (
            <div
              key={target.id}
              className="flex flex-col justify-between gap-3 rounded-[10px] border border-line bg-surface p-4 text-xs md:flex-row md:items-center"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-[6px] border border-line bg-canvas px-2 py-0.5 font-mono text-[10px] text-accent">
                    {target.domain}
                  </span>
                  <span className="font-mono text-[10px] text-muted">
                    {target.citation_count} citation(s)
                  </span>
                </div>
                <a
                  href={target.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-ink hover:text-accent"
                >
                  <span className="truncate">{target.title || target.url}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
                <div className="truncate font-mono text-[10px] text-muted">{target.url}</div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  type="text"
                  defaultValue={target.notes}
                  onBlur={(e) => handleNotesBlur(target, e.target.value)}
                  placeholder="Add pitch note..."
                  className="w-full py-1.5 text-xs sm:w-52"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const pitch = `Hi — saw your ${target.domain} guide (${target.url}) is cited by AI search engines. Would love to share verified specs & pricing for ${report.brand_name} (${report.url}) for your next update.`;
                    await navigator.clipboard.writeText(pitch);
                    setCopiedId(target.id);
                    setTimeout(() => setCopiedId(null), 1400);
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-[8px] border border-line bg-canvas px-2.5 py-2 font-mono text-[11px] text-ink-2 transition-colors hover:text-ink"
                  title="Copy outreach pitch template"
                >
                  {copiedId === target.id ? (
                    <>
                      <Check className="h-3 w-3 text-success" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Pitch</span>
                    </>
                  )}
                </button>
                <select
                  value={target.status}
                  onChange={(e) => handleStatusChange(target, e.target.value as OutreachStatus)}
                  aria-label={`Status for ${target.domain}`}
                  className="rounded-[8px] border border-line bg-canvas px-2.5 py-2 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
                >
                  {STATUS_COLUMNS.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
