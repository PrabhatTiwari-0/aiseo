"use client";

import { Loader2, Radio } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Textarea } from "@/components/ui/Input";
import { fetchHistory, streamScan } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";

type EngineChoice = "gemini" | "perplexity" | "openai";

const ENGINE_OPTIONS: Array<{ id: EngineChoice; label: string }> = [
  { id: "gemini", label: "Gemini (Google Search)" },
  { id: "perplexity", label: "Perplexity Sonar" },
  { id: "openai", label: "OpenAI Web Search" },
];

export function ScanModal() {
  const open = useAiseoStore((s) => s.scanModalOpen);
  const setOpen = useAiseoStore((s) => s.setScanModalOpen);
  const isScanning = useAiseoStore((s) => s.isScanning);
  const scanStatusText = useAiseoStore((s) => s.scanStatusText);
  const liveAudit = useAiseoStore((s) => s.liveAudit);
  const liveProbes = useAiseoStore((s) => s.liveProbes);
  const scanTotalPrompts = useAiseoStore((s) => s.scanTotalPrompts);
  const scanError = useAiseoStore((s) => s.scanError);

  const startScanProgress = useAiseoStore((s) => s.startScanProgress);
  const setScanStage = useAiseoStore((s) => s.setScanStage);
  const setLiveAudit = useAiseoStore((s) => s.setLiveAudit);
  const appendLiveProbe = useAiseoStore((s) => s.appendLiveProbe);
  const setScanError = useAiseoStore((s) => s.setScanError);
  const finishScan = useAiseoStore((s) => s.finishScan);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);
  const setHistory = useAiseoStore((s) => s.setHistory);

  const [url, setUrl] = useState("");
  const [brandName, setBrandName] = useState("");
  const [industry, setIndustry] = useState("");
  const [competitors, setCompetitors] = useState("");
  const [prompts, setPrompts] = useState("");
  const [engines, setEngines] = useState<EngineChoice[]>(["gemini"]);
  const [checkJsDiff, setCheckJsDiff] = useState(false);
  const [useCache, setUseCache] = useState(true);
  const [geminiKey, setGeminiKey] = useState("");
  const [perplexityKey, setPerplexityKey] = useState("");
  const [openaiKey, setOpenaiKey] = useState("");
  const [showKeys, setShowKeys] = useState(false);

  const toggleEngine = (id: EngineChoice) => {
    setEngines((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((e) => e !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    startScanProgress();

    try {
      await streamScan(
        {
          url: url.trim(),
          brand_name: brandName.trim(),
          industry: industry.trim(),
          competitors: competitors
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          prompts: prompts
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          engines,
          check_js_diff: checkJsDiff,
          use_cache: useCache,
          gemini_api_key: geminiKey.trim() || null,
          perplexity_api_key: perplexityKey.trim() || null,
          openai_api_key: openaiKey.trim() || null,
          allow_demo_fallback: true,
        },
        {
          onStage: (stage) => setScanStage(stage.message, stage.total_prompts),
          onAuditComplete: (audit) => setLiveAudit(audit),
          onPromptProbed: (evt) => appendLiveProbe(evt.probe),
          onComplete: async ({ report, graph }) => {
            setReportAndGraph(report, graph);
            finishScan();
            setOpen(false);
            try {
              setHistory(await fetchHistory());
            } catch {
              // Non-fatal history refresh failure
            }
          },
        },
      );
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Scan failed");
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      disableClose={isScanning}
      title="Run Multi-Engine AISEO Scan"
      description="Streams technical audit, multi-engine AI probes, and 3D citation graph in real time."
    >
      <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="scan-url" className="mb-1 block font-medium text-ink-2">
              Website URL
            </label>
            <Input
              id="scan-url"
              type="text"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://linear.app"
            />
          </div>
          <div>
            <label htmlFor="scan-brand" className="mb-1 block font-medium text-ink-2">
              Brand Name
            </label>
            <Input
              id="scan-brand"
              type="text"
              required
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="Linear"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="scan-industry" className="mb-1 block font-medium text-ink-2">
              Industry / Category
            </label>
            <Input
              id="scan-industry"
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="Project management SaaS"
            />
          </div>
          <div>
            <label htmlFor="scan-comp" className="mb-1 block font-medium text-ink-2">
              Competitors (comma-separated)
            </label>
            <Input
              id="scan-comp"
              type="text"
              value={competitors}
              onChange={(e) => setCompetitors(e.target.value)}
              placeholder="Jira, Asana, Shortcut"
            />
          </div>
        </div>

        <div>
          <span className="mb-1.5 block font-medium text-ink-2">AI Search Engines to Probe</span>
          <div className="flex flex-wrap gap-2">
            {ENGINE_OPTIONS.map((opt) => {
              const selected = engines.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleEngine(opt.id)}
                  className={`rounded-[6px] border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                    selected
                      ? "border-accent bg-accent/10 text-ink"
                      : "border-line bg-canvas text-ink-2 hover:text-ink"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="scan-prompts" className="mb-1 block font-medium text-ink-2">
            Buyer-Intent Prompts (one per line, optional)
          </label>
          <Textarea
            id="scan-prompts"
            rows={3}
            value={prompts}
            onChange={(e) => setPrompts(e.target.value)}
            placeholder="Leave blank to auto-generate 3–4 buyer prompts..."
          />
        </div>

        <div className="flex flex-wrap gap-4 pt-1 text-[11px] text-ink-2">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={checkJsDiff}
              onChange={(e) => setCheckJsDiff(e.target.checked)}
              className="rounded border-line accent-accent"
            />
            <span>Headless JS-vs-HTML Diff</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={useCache}
              onChange={(e) => setUseCache(e.target.checked)}
              className="rounded border-line accent-accent"
            />
            <span>24h Prompt Cache</span>
          </label>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setShowKeys((v) => !v)}
            className="font-mono text-[11px] text-accent hover:underline"
          >
            {showKeys ? "Hide API key overrides" : "+ Override API keys for this scan"}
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

        {isScanning && (
          <div className="space-y-2 rounded-[8px] border border-accent/30 bg-accent/10 p-3">
            <div className="flex items-center gap-2 font-medium text-ink">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
              <span>{scanStatusText}</span>
            </div>
            {liveAudit && (
              <div className="flex items-center gap-2 font-mono text-[11px] text-success">
                <Radio className="h-3 w-3" />
                <span>Technical readiness scored: {liveAudit.readiness_score}/100</span>
              </div>
            )}
            {scanTotalPrompts > 0 && (
              <div className="font-mono text-[11px] text-ink-2">
                Probes completed: {liveProbes.length}/{scanTotalPrompts}
              </div>
            )}
          </div>
        )}

        {scanError && (
          <div className="rounded-[8px] border border-error/30 bg-error/10 p-2.5 text-error">
            {scanError}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={isScanning}
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isScanning}>
            {isScanning ? "Streaming Scan..." : "Start Scan"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
