"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { EngineLogo } from "@/components/hud/ui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useScan } from "@/hooks/useScan";
import { suggestPrompts } from "@/lib/api";
import { getEngineDisplayState } from "@/lib/layers";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { PlanTier } from "@/types/aiseo";

type EngineChoice = "gemini" | "perplexity" | "openai";
type WizardStep = 1 | 2 | 3 | 4;

const STEPS: Array<{ step: WizardStep; label: string }> = [
  { step: 1, label: "Your site" },
  { step: 2, label: "Competitors" },
  { step: 3, label: "Buyer questions" },
  { step: 4, label: "Engines" },
];

const ENGINE_OPTIONS: Array<{ id: EngineChoice; label: string; blurb: string }> = [
  { id: "gemini", label: "Gemini", blurb: "Google Search AI grounding" },
  { id: "perplexity", label: "Perplexity", blurb: "Real-time cited web answers" },
  { id: "openai", label: "ChatGPT", blurb: "OpenAI web search" },
];

const PLAN_PROMPT_LIMIT: Record<PlanTier, number> = {
  free: 3,
  starter: 15,
  growth: 50,
  agency: 100,
};

function guessBrand(rawUrl: string): string {
  try {
    const withProto = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
    const host = new URL(withProto).hostname.replace(/^www\./i, "");
    const first = host.split(".")[0] ?? "";
    return first ? first.charAt(0).toUpperCase() + first.slice(1) : "";
  } catch {
    return "";
  }
}

export function ScanWizard({
  mode = "modal",
  onCancel,
  onSubmitted,
}: {
  mode?: "inline" | "modal";
  onCancel?: () => void;
  onSubmitted?: () => void;
}) {
  const searchParams = useSearchParams();
  const scanPrefill = useAiseoStore((s) => s.scanPrefill);
  const scanModalShowKeys = useAiseoStore((s) => s.scanModalShowKeys);
  const health = useAiseoStore((s) => s.health);
  const user = useAiseoStore((s) => s.user);
  const report = useAiseoStore((s) => s.report);
  const isScanning = useAiseoStore((s) => s.isScanning);
  const { runScan } = useScan();

  const planTier: PlanTier = user?.plan_tier ?? "free";
  const promptCap = PLAN_PROMPT_LIMIT[planTier] ?? 3;
  // The server refuses the raw-vs-rendered comparison below Growth, so don't offer it as live.
  const canJsDiff = planTier === "growth" || planTier === "agency";

  const [step, setStep] = useState<WizardStep>(1);
  const [url, setUrl] = useState("");
  const [brandName, setBrandName] = useState("");
  const [brandTouched, setBrandTouched] = useState(false);
  const [industry, setIndustry] = useState("");

  const [competitorList, setCompetitorList] = useState<string[]>([]);
  const [compDraft, setCompDraft] = useState("");

  const [promptOptions, setPromptOptions] = useState<string[]>([]);
  const [selectedPrompts, setSelectedPrompts] = useState<string[]>([]);
  const [promptDraft, setPromptDraft] = useState("");
  const [suggesting, setSuggesting] = useState(false);

  const [engines, setEngines] = useState<EngineChoice[]>(["gemini"]);
  const [checkJsDiff, setCheckJsDiff] = useState(false);
  const [useCache, setUseCache] = useState(true);
  const [showKeys, setShowKeys] = useState(false);
  const [geminiKey, setGeminiKey] = useState("");
  const [perplexityKey, setPerplexityKey] = useState("");
  const [openaiKey, setOpenaiKey] = useState("");

  useEffect(() => {
    try {
      const g = window.sessionStorage.getItem("aiseo.byok.gemini");
      const p = window.sessionStorage.getItem("aiseo.byok.perplexity");
      const o = window.sessionStorage.getItem("aiseo.byok.openai");
      if (g) setGeminiKey(g);
      if (p) setPerplexityKey(p);
      if (o) setOpenaiKey(o);
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  // Sync URL/brand prefills from Hero -> Signup -> Workspace or sessionStorage across reloads.
  useEffect(() => {
    const fromStore = scanPrefill;
    const urlParam = searchParams.get("url");
    if (fromStore && !url) {
      setUrl(fromStore.url);
      if (fromStore.brand && !brandTouched) {
        setBrandName(fromStore.brand);
        setBrandTouched(true);
      }
      return;
    }
    if (urlParam && !url) {
      setUrl(urlParam);
      const guessed = guessBrand(urlParam);
      if (guessed && !brandTouched) setBrandName(guessed);
    }
  }, [scanPrefill, searchParams, url, brandTouched]);

  // If opened from "Connect engine", start on Step 4 with API key fields visible.
  useEffect(() => {
    if (scanModalShowKeys) {
      if (!url && report?.url) setUrl(report.url);
      if (!brandName && report?.brand_name) setBrandName(report.brand_name);
      setStep(4);
      setShowKeys(true);
    }
  }, [scanModalShowKeys, report, url, brandName]);

  const canAdvanceStep1 = Boolean(url.trim() && brandName.trim());

  const handleUrlChange = (val: string) => {
    setUrl(val);
    if (!brandTouched) {
      const guessed = guessBrand(val);
      if (guessed) setBrandName(guessed);
    }
  };

  const addCompetitorsFromText = (raw: string) => {
    const incoming = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!incoming.length) return;
    setCompetitorList((prev) => {
      const next = [...prev];
      for (const item of incoming) {
        if (!next.some((existing) => existing.toLowerCase() === item.toLowerCase())) {
          next.push(item);
        }
      }
      return next.slice(0, 8);
    });
    setCompDraft("");
  };

  const loadSuggestedPrompts = async () => {
    if (!url.trim() || !brandName.trim() || suggesting) return;
    setSuggesting(true);
    try {
      const list = await suggestPrompts({
        url: url.trim(),
        brand_name: brandName.trim(),
        industry: industry.trim(),
        competitors: competitorList,
      });
      if (list.length > 0) {
        setPromptOptions(list);
        setSelectedPrompts((prev) => (prev.length ? prev : list.slice(0, promptCap)));
      }
    } finally {
      setSuggesting(false);
    }
  };

  const goToStep = (next: WizardStep) => {
    if (next > 1 && !canAdvanceStep1) return;
    setStep(next);
    if (next === 3 && promptOptions.length === 0 && url.trim() && brandName.trim()) {
      void loadSuggestedPrompts();
    }
  };

  const togglePrompt = (p: string) => {
    setSelectedPrompts((prev) => {
      if (prev.includes(p)) return prev.filter((item) => item !== p);
      if (prev.length >= promptCap) return prev;
      return [...prev, p];
    });
  };

  const addCustomPrompt = () => {
    const clean = promptDraft.trim();
    if (!clean) return;
    if (!promptOptions.includes(clean)) {
      setPromptOptions((prev) => [clean, ...prev]);
    }
    setSelectedPrompts((prev) =>
      prev.includes(clean) || prev.length >= promptCap ? prev : [clean, ...prev],
    );
    setPromptDraft("");
  };

  const toggleEngine = (id: EngineChoice) => {
    setEngines((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((e) => e !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const anyEngineHasKey = useMemo(() => {
    return engines.some((eng) => {
      if (eng === "gemini") return Boolean(health?.gemini_configured || geminiKey.trim());
      if (eng === "perplexity") return Boolean(health?.perplexity_configured || perplexityKey.trim());
      return Boolean(health?.openai_configured || openaiKey.trim());
    });
  }, [engines, geminiKey, perplexityKey, openaiKey, health]);

  const submitScan = () => {
    if (!canAdvanceStep1 || isScanning) return;
    const pendingComp = compDraft.trim()
      ? [
          ...competitorList,
          ...compDraft
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        ]
      : competitorList;

    onSubmitted?.();
    void runScan({
      url: url.trim(),
      brand_name: brandName.trim(),
      industry: industry.trim(),
      competitors: Array.from(new Set(pendingComp)),
      prompts: selectedPrompts.slice(0, promptCap),
      engines,
      check_js_diff: canJsDiff && checkJsDiff,
      use_cache: useCache,
      gemini_api_key: geminiKey.trim() || null,
      perplexity_api_key: perplexityKey.trim() || null,
      openai_api_key: openaiKey.trim() || null,
      allow_demo_fallback: true,
    });
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2 sm:hidden">
        <div className="flex justify-between gap-3 text-body-sm">
          <span className="font-medium text-ink">{STEPS[step - 1].label}</span>
          <span className="text-ink-2">Step {step} of {STEPS.length}</span>
        </div>
        <div className="flex gap-1.5" aria-hidden>
          {STEPS.map((s) => <span key={s.step} className={`h-1 flex-1 rounded-full ${step >= s.step ? "bg-accent" : "bg-line"}`} />)}
        </div>
      </div>
      {step === 1 && health && !anyEngineHasKey && (
        <p className="rounded-control border border-line bg-subtle p-3 text-body-sm text-ink-2">
          Your site check is live. AI answers will be simulated and won’t count as measured recommendations.
        </p>
      )}
      {/* 4-step progress indicator */}
      <nav aria-label="Scan setup steps" className="hidden sm:grid sm:grid-cols-4 gap-1.5">
        {STEPS.map((s) => {
          const active = step === s.step;
          const done = step > s.step;
          const clickable = s.step === 1 || canAdvanceStep1;
          return (
            <button
              key={s.step}
              type="button"
              disabled={!clickable}
              onClick={() => goToStep(s.step)}
              className={`flex flex-col gap-1 rounded-[8px] border px-2.5 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                active
                  ? "border-accent bg-accent/5 text-ink"
                  : done
                    ? "border-line bg-subtle/60 text-ink"
                    : "border-line bg-canvas text-ink-2 hover:text-ink"
              }`}
            >
              <span className="flex items-center justify-between text-[10px] text-muted">
                <span>0{s.step}</span>
                {done && <Check className="h-3 w-3 text-success" aria-hidden />}
              </span>
              <span className="truncate text-[12px] font-medium">{s.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Step 1: Your site */}
      {step === 1 && (
        <div className="space-y-3.5 text-[13px]">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="wizard-url" className="mb-1 block text-[12px] font-medium text-ink">
                Website URL
              </label>
              <Input
                id="wizard-url"
                type="text"
                inputMode="url"
                autoComplete="url"
                autoCapitalize="none"
                spellCheck={false}
                required
                autoFocus={mode === "inline"}
                value={url}
                onChange={(e) => handleUrlChange(e.target.value)}
                placeholder="https://linear.app"
              />
            </div>
            <div>
              <label htmlFor="wizard-brand" className="mb-1 block text-[12px] font-medium text-ink">
                Brand name
              </label>
              <Input
                id="wizard-brand"
                type="text"
                required
                value={brandName}
                onChange={(e) => {
                  setBrandTouched(true);
                  setBrandName(e.target.value);
                }}
                placeholder="Linear"
              />
            </div>
          </div>

          <div>
            <label htmlFor="wizard-industry" className="mb-1 block text-[12px] font-medium text-ink">
              Category <span className="font-normal text-muted">(optional)</span>
            </label>
            <Input
              id="wizard-industry"
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g. Project management SaaS for software teams"
            />
          </div>
        </div>
      )}

      {/* Step 2: Competitors */}
      {step === 2 && (
        <div className="space-y-3 text-[13px]">
          <div>
            <div className="text-[13px] font-medium text-ink">Who do buyers compare you with?</div>
            <p className="mt-0.5 text-[12px] text-ink-2">
              Optional — OpticGEO tracks how often these competitors appear alongside or ahead of {brandName}.
            </p>
          </div>

          <div className="flex gap-2">
            <Input
              type="text"
              value={compDraft}
              onChange={(e) => setCompDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addCompetitorsFromText(compDraft);
                }
              }}
              placeholder="Add competitor (e.g. Jira, Asana) and press Enter"
              aria-label="Add competitor"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => addCompetitorsFromText(compDraft)}
              disabled={!compDraft.trim()}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              <span>Add</span>
            </Button>
          </div>

          {competitorList.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {competitorList.map((comp) => (
                <span
                  key={comp}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[12px] text-ink"
                >
                  <span>{comp}</span>
                  <button
                    type="button"
                    onClick={() => setCompetitorList((prev) => prev.filter((c) => c !== comp))}
                    aria-label={`Remove ${comp}`}
                    className="rounded-full p-0.5 text-muted hover:text-ink"
                  >
                    <X className="h-3 w-3" aria-hidden />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Step 3: Buyer questions */}
      {step === 3 && (
        <div className="space-y-3 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[13px] font-medium text-ink">What would a buyer ask AI?</div>
              <div className="text-[12px] tabular-nums text-ink-2">
                {selectedPrompts.length} of {promptCap} questions selected on{" "}
                <span className="capitalize">{planTier}</span> plan
              </div>
            </div>
            <button
              type="button"
              disabled={!canAdvanceStep1 || suggesting}
              onClick={() => void loadSuggestedPrompts()}
              className="inline-flex items-center gap-1 rounded-[6px] border border-line bg-canvas px-2.5 py-1 text-[12px] font-medium text-accent hover:border-accent/40 disabled:opacity-50"
            >
              {suggesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span>{suggesting ? "Suggesting…" : "Refresh suggestions"}</span>
            </button>
          </div>

          <div className="flex gap-2">
            <Input
              type="text"
              value={promptDraft}
              onChange={(e) => setPromptDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomPrompt();
                }
              }}
              placeholder={`Add custom buyer question for ${brandName}...`}
              aria-label="Add custom buyer question"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={addCustomPrompt}
              disabled={!promptDraft.trim() || selectedPrompts.length >= promptCap}
            >
              Add
            </Button>
          </div>

          {promptOptions.length > 0 ? (
            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {promptOptions.map((q) => {
                const checked = selectedPrompts.includes(q);
                const disabled = !checked && selectedPrompts.length >= promptCap;
                return (
                  <label
                    key={q}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-[8px] border px-3 py-2 text-[12px] transition-colors ${
                      checked
                        ? "border-accent/50 bg-accent/5 text-ink"
                        : "border-line bg-canvas text-ink-2 hover:text-ink"
                    } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => togglePrompt(q)}
                      className="mt-0.5 h-4 w-4 rounded border-line accent-accent"
                    />
                    <span className="leading-snug">{q}</span>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="rounded-[8px] border border-dashed border-line px-3 py-2.5 text-[12px] text-ink-2">
              {suggesting
                ? "Generating tailored buyer questions from your site…"
                : "Leave unselected to auto-generate default buyer questions when the scan runs."}
            </p>
          )}
        </div>
      )}

      {/* Step 4: Engines & options */}
      {step === 4 && (
        <div className="space-y-3.5 text-[13px]">
          <div>
            <div className="mb-1.5 text-[12px] font-medium text-ink">AI Search Engines</div>
            <div className="grid gap-2 sm:grid-cols-3">
              {ENGINE_OPTIONS.map((opt) => {
                const hasKey =
                  opt.id === "gemini"
                    ? Boolean(health?.gemini_configured || geminiKey.trim())
                    : opt.id === "perplexity"
                      ? Boolean(health?.perplexity_configured || perplexityKey.trim())
                      : Boolean(health?.openai_configured || openaiKey.trim());
                const info = getEngineDisplayState({
                  engine: opt.id,
                  planTier,
                  serverConfigured: opt.id === "gemini" ? Boolean(health?.gemini_configured) : opt.id === "perplexity" ? Boolean(health?.perplexity_configured) : Boolean(health?.openai_configured),
                  hasSessionKey:
                    (opt.id === "gemini" && Boolean(geminiKey.trim())) ||
                    (opt.id === "perplexity" && Boolean(perplexityKey.trim())) ||
                    (opt.id === "openai" && Boolean(openaiKey.trim())),
                });
                const disabled = info.state === "locked" || (opt.id !== "gemini" && !hasKey);
                const selected = !disabled && engines.includes(opt.id);

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleEngine(opt.id)}
                    className={`flex flex-col items-start gap-1 rounded-[10px] border p-3 text-left transition-colors ${
                      disabled
                        ? "cursor-not-allowed border-line bg-subtle/60 text-muted opacity-75"
                        : selected
                          ? "border-accent bg-accent/5 text-ink"
                          : "border-line bg-canvas text-ink-2 hover:text-ink"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                        <EngineLogo engine={opt.id} size={14} />
                        {opt.label}
                      </span>
                      {info.state === "locked" ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                          <Lock className="h-3 w-3" aria-hidden />
                          {info.requiredPlan}
                        </span>
                      ) : info.state === "connected" || info.state === "session" ? (
                        <span className="text-[10px] text-success">{info.label}</span>
                      ) : info.state === "simulated" ? (
                        <span className="text-[10px] text-warning">{info.label}</span>
                      ) : (
                        <span className="text-[10px] text-muted">{info.label}</span>
                      )}
                    </div>
                    <span className="text-[11px] text-ink-2">
                      {info.state === "locked" ? info.label : opt.blurb}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {!anyEngineHasKey && (
            <div className="flex items-start gap-2 rounded-[8px] border border-warning/30 bg-warning/10 px-3 py-2 text-[12px] text-ink-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
              <span>
                We&apos;ll show <strong>simulated answers</strong>, clearly labelled, until you connect an API key or upgrade. Technical site checks always run live.
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-4 text-[12px] text-ink-2">
            <label
              className={`flex items-center gap-2 ${canJsDiff ? "cursor-pointer" : "cursor-not-allowed text-muted"}`}
              title={canJsDiff ? undefined : "Available on the Growth plan"}
            >
              <input
                type="checkbox"
                checked={canJsDiff && checkJsDiff}
                disabled={!canJsDiff}
                onChange={(e) => setCheckJsDiff(e.target.checked)}
                className="h-4 w-4 rounded border-line accent-accent disabled:opacity-50"
              />
              <span>Compare raw HTML vs rendered page</span>
              {!canJsDiff && (
                <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                  <Lock className="h-3 w-3" aria-hidden />
                  Growth
                </span>
              )}
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={useCache}
                onChange={(e) => setUseCache(e.target.checked)}
                className="h-4 w-4 rounded border-line accent-accent"
              />
              <span>24h answer cache</span>
            </label>
          </div>

          {planTier === "growth" || planTier === "agency" ? (
            <div>
              <button
                type="button"
                onClick={() => setShowKeys((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-accent hover:underline"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden />
                <span>{showKeys ? "Hide API key fields" : "+ Add your own API keys (BYOK)"}</span>
              </button>
              {showKeys && (
                <div className="mt-2 space-y-2 rounded-[8px] border border-line bg-canvas p-3">
                  <Input
                    type="password"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    placeholder="Gemini API Key (optional)"
                  />
                  <Input
                    type="password"
                    value={perplexityKey}
                    onChange={(e) => setPerplexityKey(e.target.value)}
                    placeholder="Perplexity API Key (optional)"
                  />
                  <Input
                    type="password"
                    value={openaiKey}
                    onChange={(e) => setOpenaiKey(e.target.value)}
                    placeholder="OpenAI API Key (optional)"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-[8px] border border-dashed border-line bg-canvas px-3 py-2 text-[12px] text-ink-2">
              <Lock className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
              <span>Using your own API keys is available on Growth and Agency plans.</span>
            </div>
          )}
        </div>
      )}

      {/* Navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <div className="flex items-center gap-2">
          {step > 1 ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => goToStep((step - 1) as WizardStep)}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              <span>Back</span>
            </Button>
          ) : (
            onCancel && (
              <Button type="button" variant="secondary" size="sm" disabled={isScanning} onClick={onCancel}>
                Cancel
              </Button>
            )
          )}
        </div>

        <div className="flex items-center gap-2">
          {step < 4 && canAdvanceStep1 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isScanning}
              onClick={submitScan}
            >
              Skip &amp; run now
            </Button>
          )}

          {step < 4 ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!canAdvanceStep1}
              onClick={() => goToStep((step + 1) as WizardStep)}
            >
              <span>Next: {STEPS[step].label}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!canAdvanceStep1 || isScanning}
              onClick={submitScan}
            >
              {isScanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>{isScanning ? "Scanning…" : "Run scan"}</span>
              {!isScanning && <ArrowRight className="h-3.5 w-3.5" aria-hidden />}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
