"use client";

import { ArrowRight, Check, X } from "lucide-react";

import { Meter, PageHeader, Segmented, StatusPill } from "@/components/hud/ui";
import { DynamicSiteXRayStack } from "@/components/three/DynamicScenes";
import { WebGLGuard } from "@/components/three/WebGLGuard";
import { useScan } from "@/hooks/useScan";
import { EXAMPLE_SCAN_ID } from "@/lib/api";
import { LAYER_META, LAYER_ORDER, layerScore, severity } from "@/lib/layers";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { ActionCategory, ScanReport } from "@/types/aiseo";

type AuditViewMode = "list" | "3d";

function plainWording(text: string): string {
  return text
    .replace(/SSR\s*\/\s*static pre-rendering/gi, "Server-rendered HTML")
    .replace(/SPA shell markers?/gi, "Empty JavaScript app shell (text hidden before JS runs)")
    .replace(/SSR\/SSG/gi, "server-rendered HTML")
    .replace(/possible JS-rendering trap/gi, "content needs JavaScript")
    .replace(/JS shell trap/gi, "content needs JavaScript")
    .replace(/client-side JS/gi, "JavaScript");
}

export function SiteAuditView({ report }: { report: ScanReport }) {
  const audit = report.technical_audit;
  const user = useAiseoStore((s) => s.user);
  const selectedXRayLayer = useAiseoStore((s) => s.selectedXRayLayer);
  const setSelectedXRayLayer = useAiseoStore((s) => s.setSelectedXRayLayer);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const openFixItem = useAiseoStore((s) => s.openFixItem);
  const setUpgradeModal = useAiseoStore((s) => s.setUpgradeModal);
  const renderDimension = useAiseoStore((s) => s.renderDimension);
  const setRenderDimension = useAiseoStore((s) => s.setRenderDimension);
  const isScanning = useAiseoStore((s) => s.isScanning);
  const { runScan } = useScan();

  const activeCategory: ActionCategory = LAYER_ORDER[selectedXRayLayer] ?? "crawlers";
  const activeMeta = LAYER_META[activeCategory];
  const activeScore = layerScore(audit, activeCategory);
  const activeSev = severity(activeScore.earned, activeScore.max);
  const activeFindings = audit.findings.filter((f) => f.category === activeCategory);

  const viewMode: AuditViewMode = renderDimension === "3d" ? "3d" : "list";
  const canJsDiff = user?.plan_tier === "growth" || user?.plan_tier === "agency";
  const isExample = report.id === EXAMPLE_SCAN_ID;

  const handleRunJsDiff = () => {
    if (isExample) return;
    if (!canJsDiff) {
      setUpgradeModal({
        open: true,
        requiredPlan: "growth",
        reason: "Compare raw HTML against headless rendered pages on the Growth plan.",
      });
      return;
    }
    const engines = report.visibility.engines_used.filter(
      (e): e is "gemini" | "perplexity" | "openai" => e !== "demo",
    );
    void runScan({
      url: report.url,
      brand_name: report.brand_name,
      industry: report.industry,
      competitors: report.competitors,
      prompts: Array.from(new Set(report.visibility.prompt_results.map((p) => p.prompt))).slice(0, 10),
      engines: engines.length ? engines : ["gemini"],
      check_js_diff: true,
      use_cache: true,
      gemini_api_key: null,
      perplexity_api_key: null,
      openai_api_key: null,
      allow_demo_fallback: true,
    });
  };

  const renderLayerEvidence = () => {
    if (activeCategory === "rendering") {
      const diff = audit.render_check.js_diff;
      const h1Ok = audit.answer_first.h1_count > 0;
      const pricingOk = audit.answer_first.has_pricing_signals && !diff?.pricing_hidden_in_js;

      if (!diff?.checked) {
        const rawWords = audit.answer_first.word_count;
        return (
          <div className="space-y-4">
            <div className="space-y-2 rounded-btn bg-subtle p-4">
              <div className="flex items-center justify-between text-body-sm">
                <span className="font-medium text-ink">Words in raw HTML</span>
                <span className="font-sans tabular-nums text-ink-2">
                  <strong className="font-medium text-ink">{rawWords.toLocaleString()} words</strong> · target 300+
                </span>
              </div>
              <Meter value={Math.min(rawWords, 300)} max={300} showLost={false} tone="accent" />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <span className="text-body-sm text-ink-2">
                  Run a headless browser pass to check if JavaScript hides extra copy.
                </span>
                <button
                  type="button"
                  disabled={isScanning || isExample}
                  title={
                    isExample
                      ? "Example report is read-only. Run your own scan to compare live rendered HTML."
                      : undefined
                  }
                  onClick={handleRunJsDiff}
                  className="inline-flex min-h-[32px] items-center rounded-btn border border-line bg-surface px-3 text-body-sm font-medium text-ink hover:bg-neutral-subtle disabled:opacity-50"
                >
                  {isExample
                    ? "Compare (read-only on example)"
                    : canJsDiff
                      ? "Compare with rendered page"
                      : "Compare (Growth plan)"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone={h1Ok ? "success" : "error"}>
                {h1Ok ? "H1 readable in HTML" : "H1 missing in raw HTML"}
              </StatusPill>
              <StatusPill tone={audit.render_check.ssr_extractable ? "success" : "error"}>
                {audit.render_check.ssr_extractable ? "Server-rendered HTML" : "Content needs JavaScript"}
              </StatusPill>
            </div>
            {!pricingOk && (
              <p className="text-body-sm text-warning-ink">
                No pricing text found in the fetched page&apos;s raw HTML.
              </p>
            )}
          </div>
        );
      }

      const rawWords = diff.raw_word_count;
      const renderedWords = diff.rendered_word_count;
      const maxWords = Math.max(1, renderedWords, rawWords);
      const faqOk = audit.schema_check.found_types.some((t) => /faq/i.test(t)) || audit.answer_first.question_headings.length > 0;

      return (
        <div className="space-y-4">
          <div className="space-y-2.5 rounded-btn bg-subtle p-4">
            <div className="flex items-center justify-between text-body-sm">
              <span className="font-medium text-ink">Raw HTML words</span>
              <span className="font-mono tabular-nums text-ink">{rawWords.toLocaleString()} words</span>
            </div>
            <Meter value={rawWords} max={maxWords} showLost={false} tone="accent" />

            <div className="flex items-center justify-between pt-1 text-body-sm">
              <span className="font-medium text-ink">Rendered page DOM</span>
              <span className="font-mono tabular-nums text-ink-2">{renderedWords.toLocaleString()} words</span>
            </div>
            <Meter value={renderedWords} max={maxWords} showLost={false} tone="competitor" />

            <p className="pt-1 text-caption text-ink-2">
              {rawWords.toLocaleString()} vs {renderedWords.toLocaleString()} words ({diff.hidden_pct}% hidden behind JavaScript)
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <StatusPill tone={h1Ok ? "success" : "error"}>
              {h1Ok ? "H1 readable in HTML" : "H1 missing in HTML"}
            </StatusPill>
            <StatusPill tone={pricingOk ? "success" : "warning"}>
              {pricingOk ? "Pricing visible in HTML" : "Pricing hidden behind JavaScript"}
            </StatusPill>
            <StatusPill tone={faqOk ? "success" : "neutral"}>
              {faqOk ? "FAQ signals present" : "No FAQ headings in HTML"}
            </StatusPill>
          </div>
        </div>
      );
    }

    if (activeCategory === "crawlers") {
      const searchBots = audit.crawler_statuses.filter((b) => b.purpose !== "training");
      const trainingBots = audit.crawler_statuses.filter((b) => b.purpose === "training");
      const groups = [
        { label: "Search & answers (scored)", bots: searchBots },
        ...(trainingBots.length > 0 ? [{ label: "Model training (not scored)", bots: trainingBots }] : []),
      ];

      return (
        <div className="space-y-4">
          {groups.map((group) => (
            <div key={group.label} className="overflow-hidden border-y border-line bg-canvas">
              <div className="border-b border-line bg-subtle px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-2">
                {group.label}
              </div>
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-line bg-subtle/60">
                  <tr>
                    <th className="px-3 py-2 text-caption font-medium text-ink-2">Bot</th>
                    <th className="px-3 py-2 text-caption font-medium text-ink-2">Owner</th>
                    <th className="px-3 py-2 text-caption font-medium text-ink-2">Policy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {group.bots.map((bot) => {
                    const blocked = bot.status === "blocked";
                    const allowed = bot.status === "allowed";
                    const partial = !blocked && Boolean(bot.blocked_paths?.length);
                    return (
                      <tr key={bot.bot_name} className="h-[44px]">
                        <td className="px-3 py-2 font-mono text-body-sm text-ink">{bot.bot_name}</td>
                        <td className="px-3 py-2 text-body-sm text-ink-2">{bot.owner}</td>
                        <td className="px-3 py-2 text-body-sm">
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              blocked
                                ? "font-medium text-error-ink"
                                : partial
                                  ? "font-medium text-warning-ink"
                                  : allowed
                                    ? "text-success-ink"
                                    : "text-ink-2"
                            }`}
                          >
                            {blocked ? (
                              <X className="h-3.5 w-3.5 shrink-0" aria-hidden />
                            ) : (
                              <Check
                                className={`h-3.5 w-3.5 shrink-0 ${partial ? "text-warning-ink" : "text-success-ink"}`}
                                aria-hidden
                              />
                            )}
                            <span>
                              {blocked
                                ? "Blocked"
                                : partial
                                  ? `Blocked on ${bot.blocked_paths?.slice(0, 2).join(", ")}`
                                  : allowed
                                    ? "Allowed"
                                    : "Default (allowed)"}
                            </span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      );
    }

    if (activeCategory === "schema") {
      const found = audit.schema_check.found_types;
      const missing = audit.schema_check.missing_recommended;
      return (
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 text-caption text-muted">Detected @type blocks</div>
            {found.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {found.map((t) => (
                  <StatusPill key={t} tone="success">
                    {t}
                  </StatusPill>
                ))}
              </div>
            ) : (
              <StatusPill tone="error">No JSON-LD blocks detected</StatusPill>
            )}
          </div>

          {missing.length > 0 && (
            <div>
              <div className="mb-1.5 text-caption text-muted">Missing recommended</div>
              <div className="flex flex-wrap gap-1.5">
                {missing.map((t) => (
                  <span
                    key={t}
                    className="inline-flex min-h-[22px] items-center rounded-control border border-dashed border-line px-2 py-0.5 text-caption text-muted"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      );
    }

    if (activeCategory === "llms_txt") {
      const llms = audit.llms_txt;
      return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={llms.exists ? "success" : "error"}>
              {llms.exists ? "Present" : "Missing /llms.txt"}
            </StatusPill>
            {llms.exists && (
              <span className="text-body-sm tabular-nums text-ink-2">
                {llms.line_count} lines
              </span>
            )}
          </div>
          {llms.preview ? (
            <pre className="max-h-48 overflow-auto rounded-btn border border-line bg-canvas p-3 pr-5 font-mono text-body-sm text-ink">
              {llms.preview}
            </pre>
          ) : (
            <p className="text-body-sm text-ink-2">
              No plain-text guide was served at <code className="font-mono text-ink">/llms.txt</code>.
            </p>
          )}
        </div>
      );
    }

    // content
    const af = audit.answer_first;
    const qPct = Math.round(af.question_heading_ratio * 100);
    return (
      <div className="space-y-3 rounded-btn bg-subtle p-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-body-sm">
            <span className="text-ink">Question headings</span>
            <span className="font-mono tabular-nums text-ink">{qPct}%</span>
          </div>
          <Meter value={qPct} max={100} />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-body-sm">
            <span className="text-ink">Comparison tables</span>
            <span className="font-mono tabular-nums text-ink">{af.table_count}</span>
          </div>
          <Meter value={Math.min(af.table_count, 3)} max={3} />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-body-sm">
            <span className="text-ink">Structured lists</span>
            <span className="font-mono tabular-nums text-ink">{af.list_count}</span>
          </div>
          <Meter value={Math.min(af.list_count, 5)} max={5} />
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Site audit"
        tooltip="Five deterministic checks showing how AI crawlers fetch and read your pages."
        actions={
          <div className="flex items-center gap-3">
            <span className="text-body-sm font-medium tabular-nums text-ink-2">
              Readiness {audit.readiness_score}/100
            </span>
            <Segmented<AuditViewMode>
              ariaLabel="Site audit view mode"
              value={viewMode}
              onChange={(mode) => setRenderDimension(mode === "3d" ? "3d" : "2d")}
              options={[
                { id: "list", label: "List" },
                { id: "3d", label: "3D" },
              ]}
            />
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: 5 layers or 3D stack */}
        <div className="lg:col-span-5">
          {viewMode === "3d" ? (
            <div className="relative h-[460px] overflow-hidden rounded-card border border-line bg-surface">
              <WebGLGuard
                fallback={
                  <div className="flex h-full items-center justify-center p-6 text-body-sm text-ink-2">
                    WebGL unavailable — switch to List to inspect layers.
                  </div>
                }
              >
                <DynamicSiteXRayStack report={report} />
              </WebGLGuard>
            </div>
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              {LAYER_ORDER.map((cat, idx) => {
                const meta = LAYER_META[cat];
                const Icon = meta.icon;
                const sc = layerScore(audit, cat);
                const sev = severity(sc.earned, sc.max);
                const selected = selectedXRayLayer === idx;

                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedXRayLayer(idx)}
                    className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                      selected
                        ? "bg-neutral-subtle shadow-[inset_2px_0_0_var(--accent)]"
                        : "hover:bg-neutral-subtle/60"
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Icon className="h-5 w-5 shrink-0 text-muted" aria-hidden />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="truncate text-body font-medium text-ink">{meta.name}</div>
                        <div className="flex items-center gap-2">
                          <div className="w-24">
                            <Meter value={sc.earned} max={sc.max} />
                          </div>
                          <span className="font-mono text-caption tabular-nums text-ink-2">
                            {sc.earned}/{sc.max}
                          </span>
                        </div>
                      </div>
                    </div>

                    <StatusPill tone={sev}>
                      {sev === "success" ? "Pass" : sev === "warning" ? "Partial" : "Critical"}
                    </StatusPill>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Detail panel */}
        <section className="flex flex-col justify-between rounded-card border border-line bg-surface p-5 lg:col-span-7">
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
              <div className="space-y-1">
                <h2 className="text-title-sm text-ink">{activeMeta.name}</h2>
                <p className="text-body-sm text-ink-2">{activeMeta.describe}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-body-sm font-semibold tabular-nums text-ink">
                  {activeScore.earned}/{activeScore.max}
                </span>
                <StatusPill tone={activeSev}>
                  {activeSev === "success" ? "Pass" : activeSev === "warning" ? "Partial" : "Critical"}
                </StatusPill>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-caption text-muted">What AI crawlers see</h3>
              {renderLayerEvidence()}
            </div>

            {activeFindings.length > 0 && (
              <div className="space-y-2 border-t border-line pt-4">
                <h3 className="text-caption text-muted">Checks</h3>
                <ul className="space-y-2">
                  {activeFindings.map((f, idx) => (
                    <li key={`${f.title}-${idx}`} className="rounded-btn bg-subtle px-3 py-2.5 text-body-sm">
                      <div className="font-medium text-ink">{plainWording(f.title)}</div>
                      <p className="mt-0.5 text-ink-2">{plainWording(f.detail)}</p>
                      {f.severity !== "pass" && (
                        <p className="mt-1 text-accent-ink">{plainWording(f.recommendation)}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {activeSev !== "success" && (
            <div className="mt-6 flex justify-end border-t border-line pt-4">
              <button
                type="button"
                onClick={() => openFixItem(activeCategory)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-btn border border-line bg-canvas px-4 py-2 text-body-sm font-medium text-ink transition-colors hover:bg-neutral-subtle"
              >
                <span>Open fix in action plan</span>
                <ArrowRight className="h-3.5 w-3.5 text-accent-ink" aria-hidden />
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
