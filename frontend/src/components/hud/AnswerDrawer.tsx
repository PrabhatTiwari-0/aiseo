"use client";

import { ExternalLink, Wrench } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";

import { Drawer } from "@/components/hud/ui/Drawer";
import { EngineLogo, engineDisplayName } from "@/components/hud/ui/EngineLogo";
import { SiteIcon } from "@/components/hud/ui/SiteIcon";
import { StatusPill } from "@/components/hud/ui/StatusPill";
import { pushToast } from "@/components/hud/ui/Toast";
import { createOutreach } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { PromptProbeResult } from "@/types/aiseo";

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function cleanAnswerText(raw: string): string {
  return raw
    .replace(/^\s*\[(?:GEMINI|PERPLEXITY|OPENAI)?\s*DEMO\]\s*/i, "")
    .replace(/\*\*|__/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function highlightReply(text: string, brandName: string, competitors: string[]): ReactNode[] {
  const names = [brandName, ...competitors].filter((n) => n.trim().length > 1);
  if (!names.length) return [text];

  const pattern = new RegExp(
    `(?<![\\w])(${names
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp)
      .join("|")})(?![\\w])(?!\\s+(?:CRM|Starter|Plus|Pro|Free|Enterprise|Cloud|Suite|Analytics)\\b)`,
    "gi",
  );

  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push(text.slice(last, start));
    const isTarget = sameName(match[0], brandName);
    nodes.push(
      <mark
        key={`${start}-${match[0]}`}
        className={
          isTarget
            ? "rounded-[3px] bg-success-subtle px-0 font-medium text-success-ink shadow-[inset_0_0_0_1px_rgba(22,163,74,0.25)] [box-decoration-clone]"
            : "rounded-[3px] bg-neutral-subtle px-0 font-medium text-ink shadow-[inset_0_0_0_1px_var(--border)] [box-decoration-clone]"
        }
      >
        {match[0]}
      </mark>,
    );
    last = start + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function AnswerDrawer({
  probe,
  brandName,
  brandUrl,
  extraCompetitors = [],
  onClose,
}: {
  probe: PromptProbeResult | null;
  brandName: string;
  brandUrl: string;
  extraCompetitors?: string[];
  onClose: () => void;
}) {
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const openFixItem = useAiseoStore((s) => s.openFixItem);
  const report = useAiseoStore((s) => s.report);
  const [addingOutreach, setAddingOutreach] = useState(false);

  useEffect(() => {
    if (!probe || typeof window === "undefined") return;
    try {
      window.localStorage.setItem("aiseo.readAnswers", "1");
    } catch {
      // Ignore storage errors.
    }
  }, [probe]);

  const suggestedCategory = useMemo(() => {
    const audit = report?.technical_audit;
    if (!audit) return "schema" as const;
    if (audit.crawler_statuses.some((b) => b.status === "blocked")) return "crawlers" as const;
    if (!audit.render_check.ssr_extractable) return "rendering" as const;
    if (!audit.llms_txt.exists) return "llms_txt" as const;
    if (audit.schema_check.found_types.length === 0) return "schema" as const;
    return "content" as const;
  }, [report]);

  const competitorNames = useMemo(() => {
    if (!probe) return [];
    const all = [...probe.mentioned_brands, ...probe.competitors_mentioned, ...extraCompetitors];
    const unique: string[] = [];
    for (const name of all) {
      if (!sameName(name, brandName) && !unique.some((u) => sameName(u, name))) {
        unique.push(name);
      }
    }
    return unique;
  }, [brandName, extraCompetitors, probe]);

  const brandHost = useMemo(() => {
    try {
      return new URL(brandUrl).hostname.replace(/^www\./i, "").toLowerCase();
    } catch {
      return "";
    }
  }, [brandUrl]);

  const replyParagraphs = useMemo(() => {
    if (!probe) return [];
    const cleaned = cleanAnswerText(probe.raw_answer || "");
    return cleaned.split(/\n{2,}/).filter(Boolean);
  }, [probe]);

  const addableSources = useMemo(() => {
    if (!probe || probe.mode === "demo") return [];
    return probe.cited_sources.filter(
      (s) => s.domain.replace(/^www\./i, "").toLowerCase() !== brandHost,
    );
  }, [brandHost, probe]);

  const handleAddSourceToOutreach = async () => {
    const first = addableSources[0];
    if (!first) {
      onClose();
      setActiveWorkspace("outreach");
      return;
    }
    setAddingOutreach(true);
    try {
      await createOutreach({
        brand_name: brandName,
        url: first.url,
        title: first.title || first.domain,
        status: "discovered",
        notes: `Cited in: ${probe?.prompt ?? ""}`,
      });
      pushToast(`Added ${first.domain} to Outreach`, { tone: "success" });
    } catch {
      pushToast("Could not add source to Outreach", { tone: "error" });
    } finally {
      setAddingOutreach(false);
    }
  };

  const whyLeftOut = useMemo(() => {
    if (!probe || probe.brand_mentioned) return null;
    if (probe.error) return probe.error;
    const domains = probe.cited_sources
      .map((s) => s.domain.replace(/^www\./i, ""))
      .filter((d) => d && d.toLowerCase() !== brandHost);
    const uniqueDomains = Array.from(new Set(domains)).slice(0, 3);
    if (uniqueDomains.length > 0) {
      return `Competitors are cited from ${uniqueDomains.join(", ")}; your site has no presence on those pages.`;
    }
    if (competitorNames.length > 0) {
      return `${competitorNames.slice(0, 3).join(", ")} matched the buyer criteria in this response.`;
    }
    return probe.accuracy_notes || "Add structured schema and answer-first comparisons on your site so engines cite you.";
  }, [brandHost, competitorNames, probe]);

  return (
    <Drawer
      open={Boolean(probe)}
      onClose={onClose}
      title={probe?.prompt ?? ""}
      headerBadge={
        probe && (
          <>
            <span className="inline-flex items-center gap-1.5 text-caption text-ink-2">
              <EngineLogo engine={probe.engine} size={14} />
              <span>{engineDisplayName(probe.engine)}</span>
            </span>
            {probe.error ? (
              <StatusPill tone="warning">Failed</StatusPill>
            ) : probe.brand_mentioned ? (
              <StatusPill tone="success">
                {probe.brand_rank ? `#${probe.brand_rank}` : "Mentioned"}
              </StatusPill>
            ) : (
              <StatusPill tone="error">Not mentioned</StatusPill>
            )}
            {probe.mode === "demo" && <StatusPill tone="simulated">Simulated</StatusPill>}
          </>
        )
      }
      footer={
        probe && (
          <>
            {probe.mode !== "demo" ? (
              <button
                type="button"
                disabled={addingOutreach}
                onClick={() => void handleAddSourceToOutreach()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-btn border border-line bg-canvas px-3 py-1.5 text-body-sm font-medium text-ink transition-colors hover:bg-neutral-subtle disabled:opacity-50"
              >
                <span>{addingOutreach ? "Adding..." : "Add source to outreach"}</span>
              </button>
            ) : (
              <span className="mr-auto text-caption text-ink-2">
                Simulated answers aren&apos;t added to outreach
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                openFixItem(suggestedCategory);
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-btn bg-accent-solid px-3.5 py-1.5 text-body-sm font-medium text-white transition-colors hover:bg-accent-hover dark:text-accent-fg"
            >
              <Wrench className="h-3.5 w-3.5" aria-hidden />
              <span>Fix this</span>
            </button>
          </>
        )
      }
    >
      {probe && (
        <div className="space-y-5">
          {whyLeftOut && (
            <div className="rounded-card border border-line bg-neutral-subtle p-3.5">
              <div className="text-caption font-semibold text-ink">Why you were left out</div>
              <p className="mt-1 text-body-sm text-ink-2">{whyLeftOut}</p>
            </div>
          )}

          <div className="space-y-3 rounded-card border border-line bg-canvas p-4">
            <div className="flex items-center gap-2 text-caption text-ink-2">
              <EngineLogo engine={probe.engine} size={14} />
              <span>{engineDisplayName(probe.engine)} reply</span>
            </div>
            <div className="space-y-2.5 text-body leading-relaxed text-ink">
              {replyParagraphs.length > 0 ? (
                replyParagraphs.map((para, idx) => (
                  <p key={idx}>{highlightReply(para, brandName, competitorNames)}</p>
                ))
              ) : (
                <p className="text-body-sm text-ink-2">No response text captured.</p>
              )}
            </div>
          </div>

          {probe.cited_sources.length > 0 && (
            <div className="space-y-2">
              <div className="text-caption text-muted">
                Sources ({probe.cited_sources.length})
              </div>
              <ol className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
                {probe.cited_sources.map((src, idx) => (
                  <li key={`${src.url}-${idx}`}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-[44px] items-center justify-between gap-3 px-3 py-2 text-body-sm hover:bg-neutral-subtle"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <SiteIcon domain={src.domain} size={16} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-ink">
                            {src.title || src.domain}
                          </span>
                          <span className="block truncate font-mono text-caption text-ink-2">
                            {src.domain}
                          </span>
                        </span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
