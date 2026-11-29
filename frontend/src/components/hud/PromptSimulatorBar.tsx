"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { useState } from "react";

import { probeFollowupPrompt } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";

export function PromptSimulatorBar() {
  const report = useAiseoStore((s) => s.report);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);

  const [prompt, setPrompt] = useState("");
  const [engine, setEngine] = useState<"gemini" | "perplexity" | "openai">("gemini");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!report) return null;

  const handleProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const data = await probeFollowupPrompt(report.id, {
        prompt: prompt.trim(),
        engine,
      });
      setReportAndGraph(data.report, data.graph);
      setPrompt("");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Probe failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pointer-events-auto flex w-full flex-col gap-1 sm:w-auto">
      {err && <div className="font-mono text-[10px] text-error">{err}</div>}
      <form
        onSubmit={handleProbe}
        className="flex w-full items-center gap-1.5 rounded-[8px] border border-line bg-surface/95 p-1 shadow-quiet backdrop-blur-md sm:w-auto"
      >
        <select
          value={engine}
          onChange={(e) => setEngine(e.target.value as "gemini" | "perplexity" | "openai")}
          aria-label="Select AI engine"
          className="shrink-0 rounded-[6px] border border-line bg-canvas px-2 py-1 font-mono text-[10px] text-ink focus:border-accent focus:outline-none"
        >
          <option value="gemini">Gemini</option>
          <option value="perplexity">Perplexity</option>
          <option value="openai">OpenAI</option>
        </select>
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={`Probe a buyer question for ${report.brand_name}...`}
          className="min-w-0 flex-1 bg-transparent px-2 py-1 text-xs text-ink placeholder:text-muted focus:outline-none sm:w-64 sm:flex-none"
        />
        <button
          type="submit"
          disabled={busy || !prompt.trim()}
          className="flex shrink-0 items-center gap-1 rounded-[6px] bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowRight className="h-3 w-3" />}
          <span>Probe</span>
        </button>
      </form>
    </div>
  );
}
