"use client";

import { useMemo } from "react";

import { DataTable, type DataTableColumn } from "@/components/hud/ui";
import { EngineLogo, engineDisplayName } from "@/components/hud/ui/EngineLogo";
import type { EngineName, PromptProbeResult } from "@/types/aiseo";

interface CompetitorRow {
  name: string;
  isYou: boolean;
  answers: number;
  avgRank: number | null;
  engines: EngineName[];
  questions: string[];
}

const norm = (s: string) => s.trim().toLowerCase();

function buildRows(brandName: string, probes: PromptProbeResult[]): CompetitorRow[] {
  const byName = new Map<string, CompetitorRow & { ranks: number[] }>();
  const you = norm(brandName);

  for (const p of probes) {
    if (p.error) continue;
    // mentioned_brands is in answer order, so its position is the brand's rank.
    const ordered = p.mentioned_brands.filter((n) => n.trim().length > 1);
    const named = [...ordered, ...p.competitors_mentioned];
    const seen = new Set<string>();
    for (const raw of named) {
      const key = norm(raw);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const row =
        byName.get(key) ??
        { name: raw.trim(), isYou: key === you, answers: 0, avgRank: null, engines: [], questions: [], ranks: [] };
      row.answers += 1;
      const pos = ordered.findIndex((n) => norm(n) === key);
      if (key === you && p.brand_rank) row.ranks.push(p.brand_rank);
      else if (pos >= 0) row.ranks.push(pos + 1);
      if (!row.engines.includes(p.engine)) row.engines.push(p.engine);
      if (!row.questions.includes(p.prompt)) row.questions.push(p.prompt);
      byName.set(key, row);
    }
  }

  return Array.from(byName.values())
    .map(({ ranks, ...row }) => ({
      ...row,
      avgRank: ranks.length ? ranks.reduce((a, b) => a + b, 0) / ranks.length : null,
    }))
    .sort((a, b) => b.answers - a.answers || (a.avgRank ?? 99) - (b.avgRank ?? 99));
}

/** "Who AI recommends instead": every brand named in the answers, with your brand for comparison. */
export function CompetitorTable({
  brandName,
  probes,
}: {
  brandName: string;
  probes: PromptProbeResult[];
}) {
  const rows = useMemo(() => buildRows(brandName, probes), [brandName, probes]);
  const total = probes.filter((p) => !p.error).length;
  // With repeated asks each row is one question's typical answer, so count questions.
  const unit = probes.some((p) => (p.runs ?? 1) > 1) ? "questions" : "answers";

  const columns: Array<DataTableColumn<CompetitorRow>> = [
    {
      key: "name",
      header: "Brand",
      render: (r) => (
        <span className="inline-flex items-center gap-2 text-body font-medium text-ink">
          {r.name}
          {r.isYou && (
            <span className="rounded-control bg-success-subtle px-1.5 py-0.5 text-caption font-medium text-success-ink">
              You
            </span>
          )}
        </span>
      ),
    },
    {
      key: "answers",
      header: "Named in",
      width: "120px",
      render: (r) => (
        <span className="whitespace-nowrap text-body-sm tabular-nums text-ink">
          {r.answers} of {total} {unit}
        </span>
      ),
    },
    {
      key: "rank",
      header: "Avg rank",
      width: "96px",
      render: (r) => (
        <span className="whitespace-nowrap text-body-sm tabular-nums text-ink-2">
          {r.avgRank === null ? "—" : `#${Number.isInteger(r.avgRank) ? r.avgRank : r.avgRank.toFixed(1)}`}
        </span>
      ),
    },
    {
      key: "engines",
      header: "Engines",
      width: "96px",
      render: (r) => (
        <span className="inline-flex items-center gap-1.5">
          {r.engines.map((e) => (
            <span key={e} title={engineDisplayName(e)}>
              <EngineLogo engine={e} size={15} />
            </span>
          ))}
        </span>
      ),
    },
    {
      key: "questions",
      header: "Questions",
      render: (r) => (
        <span className="block max-w-[320px] truncate text-body-sm text-ink-2" title={r.questions.join("\n")}>
          {r.questions[0]}
          {r.questions.length > 1 && <span className="text-muted"> +{r.questions.length - 1} more</span>}
        </span>
      ),
    },
  ];

  if (rows.length === 0) return null;

  return (
    <section className="space-y-3" aria-labelledby="competitors-heading">
      <h2 id="competitors-heading" className="text-title-sm text-ink">
        Who AI recommends instead
      </h2>
      <DataTable<CompetitorRow> rows={rows} columns={columns} rowKey={(r) => r.name} />
    </section>
  );
}
