"use client";

import { AlertTriangle, ArrowRight, Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useScan } from "@/hooks/useScan";
import { useAiseoStore } from "@/store/useAiseoStore";

/** URL + brand + competitors → streamed scan. Used on the Overview and the first-audit screen. */
export function QuickScanForm({ autoFocus = false }: { autoFocus?: boolean }) {
  const running = useAiseoStore((s) => s.isScanning);
  const health = useAiseoStore((s) => s.health);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);
  const { runScan } = useScan();

  const [url, setUrl] = useState("");
  const [brandName, setBrandName] = useState("");
  const [competitors, setCompetitors] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || !brandName.trim() || running) return;
    void runScan({
      url: url.trim(),
      brand_name: brandName.trim(),
      industry: "",
      competitors: competitors
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      prompts: [],
      engines: ["gemini"],
      check_js_diff: false,
      use_cache: true,
      gemini_api_key: null,
      perplexity_api_key: null,
      openai_api_key: null,
      allow_demo_fallback: true,
    });
    setUrl("");
    setBrandName("");
    setCompetitors("");
  };

  return (
    <div>
      <form onSubmit={handleSubmit} className="grid gap-2.5 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <Input
            type="url"
            required
            autoFocus={autoFocus}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Website URL (e.g. https://linear.app)"
            aria-label="Website URL"
          />
        </div>
        <div className="sm:col-span-3">
          <Input
            type="text"
            required
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            placeholder="Brand name (e.g. Linear)"
            aria-label="Brand name"
          />
        </div>
        <div className="sm:col-span-3">
          <Input
            type="text"
            value={competitors}
            onChange={(e) => setCompetitors(e.target.value)}
            placeholder="Competitors (e.g. Jira, Asana)"
            aria-label="Competitors"
          />
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={running} className="w-full">
            {running ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Scanning</span>
              </>
            ) : (
              <>
                <span>Run Audit</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </Button>
        </div>
      </form>

      {health && !health.gemini_configured && (
        <p className="mt-2.5 flex items-start gap-1.5 text-[12px] text-ink-2">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
          <span>
            No Gemini API key is configured, so AI answers will be <strong>simulated</strong>. Site
            checks are always real. For real answers, add a key under{" "}
            <button
              type="button"
              onClick={() => setScanModalOpen(true)}
              className="font-medium text-accent hover:underline"
            >
              Advanced Scan Options
            </button>
            .
          </span>
        </p>
      )}
    </div>
  );
}
