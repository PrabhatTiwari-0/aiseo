"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { CopyCodeBlock, NotesList } from "@/components/hud/CopyCodeBlock";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useCountUp } from "@/hooks/useCountUp";
import { useScan } from "@/hooks/useScan";
import { fetchActionPlan, setActionDone, verifyActions } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";
import type {
  ActionCategory,
  ActionItem,
  ActionPlan,
  FixKey,
  ScanReport,
  VerifyResponse,
} from "@/types/aiseo";

const CODE_FIXES: Record<Exclude<FixKey, "answer_first_rewrites">, { title: string; subtitle: string }> = {
  robots_txt_snippet: { title: "robots.txt allow block", subtitle: "Add to your /robots.txt" },
  llms_txt: { title: "/llms.txt", subtitle: "Save at your domain root, served as plain text" },
  json_ld_organization: { title: "JSON-LD: Organization", subtitle: "Paste inside <head>" },
  json_ld_product_or_app: {
    title: "JSON-LD: Product / SoftwareApplication",
    subtitle: "Paste inside <head>",
  },
  json_ld_faq: { title: "JSON-LD: FAQPage", subtitle: "Paste inside <head>" },
};

type Outcome = "verified" | "improved" | "unchanged";

function timeAgo(iso: string | null) {
  if (!iso) return "";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString();
}

function StatusBadge({ status }: { status: ActionItem["status"] }) {
  if (status === "verified")
    return (
      <Badge tone="success">
        <CheckCircle2 className="h-3 w-3" aria-hidden /> Verified
      </Badge>
    );
  if (status === "improved") return <Badge tone="warning">Improved</Badge>;
  if (status === "done") return <Badge tone="accent">Marked done</Badge>;
  return <Badge tone="neutral">To do</Badge>;
}

function VerifiedLine({ item, fresh }: { item: ActionItem; fresh: boolean }) {
  const v = item.verified;
  if (!v) return null;
  const anim = fresh ? "animate-rise" : "";
  if (item.status === "verified") {
    return (
      <p className={`mt-2 flex items-start gap-1.5 text-[12px] text-ink ${anim}`}>
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
        <span>
          Fixed and confirmed on your live site ({v.earned}/{v.max_points}) · checked{" "}
          {timeAgo(item.verified_at)}.
        </span>
      </p>
    );
  }
  if (item.status === "improved") {
    return (
      <p className={`mt-2 flex items-start gap-1.5 text-[12px] text-ink ${anim}`}>
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
        <span>
          Improved on your live site: {item.earned_at_scan} → {v.earned}/{v.max_points}. Still to
          do: {v.summary}
        </span>
      </p>
    );
  }
  return (
    <p className={`mt-2 flex items-start gap-1.5 text-[12px] text-ink ${anim}`}>
      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
      <span>
        Not fixed on your live site yet ({v.earned}/{v.max_points}): {v.summary} Just deployed?
        Caches can take a few minutes.
      </span>
    </p>
  );
}

function HowToFix({ item, report }: { item: ActionItem; report: ScanReport }) {
  return (
    <div className="mt-3 space-y-3 border-t border-line pt-3">
      <ol className="list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-ink">
        {item.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {item.fix_keys.map((key) =>
        key === "answer_first_rewrites" ? (
          <div key={key} className="space-y-2">
            {report.fixes.answer_first_rewrites.length > 0 && (
              <div className="text-[12px] font-medium text-ink-2">Suggested question headings</div>
            )}
            <div className="overflow-hidden rounded-[8px] border border-line empty:hidden">
              <NotesList notes={report.fixes.notes?.answer_first_rewrites} />
            </div>
            {report.fixes.answer_first_rewrites.map((rw) => (
              <div key={rw.suggested_h2} className="rounded-[8px] border border-line bg-canvas p-3">
                <div className="text-[13px] font-semibold text-ink">{rw.suggested_h2}</div>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-2">{rw.suggested_answer}</p>
              </div>
            ))}
          </div>
        ) : report.fixes[key].trim() ? (
          <CopyCodeBlock
            key={key}
            title={CODE_FIXES[key].title}
            subtitle={CODE_FIXES[key].subtitle}
            code={report.fixes[key]}
            notes={report.fixes.notes?.[key]}
          />
        ) : (
          <div key={key} className="overflow-hidden rounded-[8px] border border-line">
            <div className="px-4 py-2.5 text-xs font-semibold text-ink">{CODE_FIXES[key].title}</div>
            <NotesList notes={report.fixes.notes?.[key]} />
          </div>
        ),
      )}
    </div>
  );
}

export function ActionPlanSection({ report }: { report: ScanReport }) {
  const isScanning = useAiseoStore((s) => s.isScanning);
  const { runScan } = useScan();

  const [plan, setPlan] = useState<ActionPlan | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<ActionCategory>>(new Set());
  const [fresh, setFresh] = useState<Set<ActionCategory>>(new Set());
  const [notice, setNotice] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  // The demo report is read-only on the server, so its ticks live only in this view.
  const [localDone, setLocalDone] = useState<Partial<Record<ActionCategory, boolean>>>({});

  useEffect(() => {
    let cancelled = false;
    setPlan(null);
    setLoadError(null);
    setLocalDone({});
    setFresh(new Set());
    setVerifyError(null);
    fetchActionPlan(report.id)
      .then((p) => {
        if (cancelled) return;
        setPlan(p);
        const first = p.items.find((i) => i.status !== "verified");
        setExpanded(new Set(first ? [first.category] : []));
      })
      .catch((err) => !cancelled && setLoadError(err instanceof Error ? err.message : "Failed to load"));
    return () => {
      cancelled = true;
    };
  }, [report.id]);

  const items = useMemo(
    () =>
      (plan?.items ?? []).map((item) =>
        !plan?.can_verify && localDone[item.category] !== undefined
          ? { ...item, done: Boolean(localDone[item.category]), status: localDone[item.category] ? "done" : "todo" }
          : item,
      ) as ActionItem[],
    [plan, localDone],
  );

  const readinessShown = useCountUp(plan ? plan.verified_readiness_score : null);
  const verifiedCount = items.filter((i) => i.status === "verified").length;
  const doneCount = items.filter((i) => i.status === "done" || i.status === "improved").length;
  const maxReadiness = plan ? plan.readiness_score + items.reduce((s, i) => s + i.readiness_points, 0) : 0;

  const setBusyFor = (key: string, on: boolean) =>
    setBusy((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const toggleExpanded = (category: ActionCategory) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });

  const toggleDone = async (item: ActionItem) => {
    const done = !item.done;
    if (!plan?.can_verify) {
      setLocalDone((prev) => ({ ...prev, [item.category]: done }));
      return;
    }
    try {
      setPlan(await setActionDone(report.id, item.category, done));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not update this item.");
    }
  };

  const handleVerifyResult = useCallback(
    (resp: VerifyResponse) => {
      setPlan(resp.plan);
      if (resp.fetch_error) {
        setVerifyError(
          `Couldn't reach ${report.url} (${resp.fetch_error}), so nothing was recorded. Check the site is up and try again.`,
        );
        setNotice("Verification failed: the site could not be reached.");
        return;
      }
      setVerifyError(null);
      const outcomes = resp.results.map<[ActionCategory, Outcome]>((r) => [
        r.category,
        r.after.earned >= r.after.max_points ? "verified" : r.after.earned > r.before ? "improved" : "unchanged",
      ]);
      setFresh(new Set(outcomes.map(([c]) => c)));
      const fixed = outcomes.filter(([, o]) => o === "verified").length;
      const improved = outcomes.filter(([, o]) => o === "improved").length;
      const pending = outcomes.length - fixed - improved;
      setNotice(
        [
          fixed && `${fixed} fixed`,
          improved && `${improved} improved`,
          pending && `${pending} not fixed yet`,
        ]
          .filter(Boolean)
          .join(", ") + ".",
      );
    },
    [report.url],
  );

  const verify = async (categories?: ActionCategory[]) => {
    const key = categories?.length === 1 ? categories[0] : "all";
    setBusyFor(key, true);
    setNotice("Checking your live site…");
    try {
      handleVerifyResult(await verifyActions(report.id, categories));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Verification failed";
      setVerifyError(msg);
      setNotice(msg);
    } finally {
      setBusyFor(key, false);
    }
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
      // Same questions as before, so the new score is a like-for-like comparison.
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

  if (loadError) {
    return (
      <div className="rounded-[12px] border border-error/30 bg-error/10 p-4 text-[13px] text-error" role="alert">
        Couldn&apos;t load the action plan: {loadError}
      </div>
    );
  }
  if (!plan) {
    return (
      <div className="flex items-center gap-2 rounded-[12px] border border-line bg-surface p-5 text-[13px] text-ink-2">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading action plan…
      </div>
    );
  }

  const readinessGain = plan.verified_readiness_score - plan.readiness_score;

  return (
    <section aria-labelledby="plan-heading" className="space-y-3">
      <div className="rounded-[12px] border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="plan-heading" className="text-[17px] font-semibold text-ink">
              Your action plan
            </h2>
            <p className="mt-0.5 max-w-2xl text-[13px] text-ink-2">
              Ordered by how many points each fix wins back. After you ship a fix, press{" "}
              <strong className="text-ink">Verify</strong>: we re-check your live site in a few seconds
              (free, no AI calls).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => verify()}
              disabled={!plan.can_verify || busy.has("all") || items.length === 0}
              title={plan.can_verify ? "Re-check every item against your live site" : "Run a scan of your own site to use Verify"}
            >
              {busy.has("all") ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              )}
              Verify all
            </Button>
            {plan.can_verify && (
              <Button size="sm" onClick={rescan} disabled={isScanning}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                Re-scan for a new score
              </Button>
            )}
          </div>
        </div>

        {items.length > 0 && (
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <div className="text-[12px] text-ink-2">Progress</div>
              <div className="mt-0.5 text-[15px] font-semibold text-ink">
                {verifiedCount} of {items.length} verified
              </div>
              <div
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-success/15"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={items.length}
                aria-valuenow={verifiedCount}
                aria-label="Fixes verified"
              >
                <div
                  className="h-full rounded-full bg-success transition-[width] duration-500"
                  style={{ width: `${(verifiedCount / items.length) * 100}%` }}
                />
              </div>
              {doneCount > 0 && (
                <div className="mt-1 text-[12px] text-ink-2">{doneCount} more marked done</div>
              )}
            </div>
            <div>
              <div className="text-[12px] text-ink-2">Site readiness</div>
              <div className="mt-0.5 text-[15px] font-semibold text-ink">
                {readinessGain !== 0 ? (
                  <>
                    {plan.readiness_score} → <span className="text-success">{readinessShown}</span>
                    <span className="ml-1 text-[12px] font-normal text-ink-2">verified</span>
                  </>
                ) : (
                  <>
                    {plan.readiness_score}
                    <span className="ml-1 text-[12px] font-normal text-ink-2">
                      now · up to {maxReadiness} when all fixed
                    </span>
                  </>
                )}
              </div>
            </div>
            <div>
              <div className="text-[12px] text-ink-2">Overall score</div>
              <div className="mt-0.5 text-[15px] font-semibold text-ink">
                {readinessGain !== 0 ? (
                  <>
                    ≈ {plan.estimated_overall_score}
                    <span className="ml-1 text-[12px] font-normal text-ink-2">
                      (was {plan.overall_score})
                    </span>
                  </>
                ) : (
                  plan.overall_score
                )}
              </div>
              {readinessGain !== 0 && (
                <div className="mt-0.5 text-[12px] text-ink-2">
                  Estimate: AI answers aren&apos;t re-checked until you re-scan.
                </div>
              )}
            </div>
          </div>
        )}

        {!plan.can_verify && (
          <p className="mt-4 rounded-[8px] border border-line bg-canvas p-3 text-[12px] text-ink-2">
            This is the demo report, so Verify is off: it checks a real live site. Run a scan of your
            own site to track fixes for real.
          </p>
        )}
        {verifyError && (
          <p className="mt-4 rounded-[8px] border border-error/30 bg-error/10 p-3 text-[12px] text-error" role="alert">
            {verifyError}
          </p>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {notice}
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-[12px] border border-success/30 bg-success/10 p-5 text-[13px] text-ink">
          <strong>No site fixes needed:</strong> every readiness check scored full marks. To appear in
          more AI answers, work through the Outreach list.
        </div>
      ) : (
        <ol className="space-y-2.5">
          {items.map((item, idx) => {
            const isOpen = expanded.has(item.category);
            const verifying = busy.has(item.category) || busy.has("all");
            const checkboxId = `done-${item.category}`;
            return (
              <li
                key={item.category}
                className={`rounded-[12px] border bg-surface p-4 transition-colors ${
                  item.status === "verified" ? "border-success/40" : "border-line"
                }`}
              >
                <div className="flex gap-3">
                  <input
                    id={checkboxId}
                    type="checkbox"
                    checked={item.done || item.status === "verified"}
                    disabled={item.status === "verified"}
                    onChange={() => toggleDone(item)}
                    className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-line accent-accent disabled:cursor-default"
                    aria-label={`Mark "${item.title}" as done`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[12px] tabular-nums text-muted">{idx + 1}.</span>
                      <h3
                        className={`text-[14px] font-semibold ${
                          item.status === "verified" ? "text-ink-2" : "text-ink"
                        }`}
                      >
                        <label htmlFor={checkboxId} className="cursor-pointer">
                          {item.title}
                        </label>
                      </h3>
                      <StatusBadge status={item.status} />
                    </div>
                    <p className="mt-0.5 text-[12px] leading-snug text-ink-2">Found: {item.why}</p>

                    <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
                      <span className="inline-flex items-center gap-1 rounded-[6px] border border-line bg-canvas px-2 py-0.5 text-ink-2">
                        <Clock className="h-3 w-3" aria-hidden /> {item.effort}
                      </span>
                      <span
                        className={`rounded-[6px] border px-2 py-0.5 ${
                          item.status === "verified"
                            ? "border-success/30 bg-success/10 text-success"
                            : "border-line bg-canvas text-ink"
                        }`}
                      >
                        {item.status === "verified" ? "Won " : ""}+{item.readiness_points} readiness
                        {item.overall_points > 0 ? ` · ≈ +${item.overall_points} overall` : ""}
                      </span>
                    </div>

                    <VerifiedLine
                      key={`${item.category}-${item.verified_at ?? "none"}`}
                      item={item}
                      fresh={fresh.has(item.category)}
                    />

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => verify([item.category])}
                        disabled={!plan.can_verify || verifying}
                        title={
                          plan.can_verify
                            ? "Re-check this on your live site"
                            : "Run a scan of your own site to use Verify"
                        }
                      >
                        {verifying ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                            Checking…
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                            {item.verified ? "Verify again" : "Verify"}
                          </>
                        )}
                      </Button>
                      <button
                        type="button"
                        onClick={() => toggleExpanded(item.category)}
                        aria-expanded={isOpen}
                        aria-controls={`fix-${item.category}`}
                        className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[13px] font-medium text-accent hover:bg-subtle"
                      >
                        How to fix
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
                          aria-hidden
                        />
                      </button>
                    </div>

                    <div id={`fix-${item.category}`} hidden={!isOpen}>
                      {isOpen && <HowToFix item={item} report={report} />}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
