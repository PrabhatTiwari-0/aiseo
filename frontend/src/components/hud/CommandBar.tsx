"use client";

import {
  Box,
  FileCode2,
  History,
  Layers,
  Moon,
  Network,
  Plus,
  Search,
  Send,
  Sparkles,
  Sun,
  TrendingUp,
} from "lucide-react";
import { useEffect, useState } from "react";

import { fetchSandbox, fetchScanWithGraph } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";

export function CommandBar() {
  const open = useAiseoStore((s) => s.commandOpen);
  const setOpen = useAiseoStore((s) => s.setCommandOpen);
  const history = useAiseoStore((s) => s.history);
  const theme = useAiseoStore((s) => s.theme);
  const setTheme = useAiseoStore((s) => s.setTheme);
  const renderDimension = useAiseoStore((s) => s.renderDimension);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setRenderDimension = useAiseoStore((s) => s.setRenderDimension);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);

  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!useAiseoStore.getState().commandOpen);
      } else if (e.key === "Escape" && useAiseoStore.getState().commandOpen) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setOpen]);

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const actions = [
    {
      id: "new-scan",
      label: "New AISEO Scan",
      hint: "Audit a URL & probe engines",
      icon: Plus,
      run: () => setScanModalOpen(true),
    },
    {
      id: "ws-overview",
      label: "Open Executive Overview & Quick Scan",
      hint: "Plain-English verdict & quick audit bar",
      icon: Sparkles,
      run: () => setActiveWorkspace("overview"),
    },
    {
      id: "ws-constellation",
      label: "View AI Answers & Citations",
      hint: "Prompts, domains & optional 3D graph",
      icon: Network,
      run: () => setActiveWorkspace("constellation"),
    },
    {
      id: "ws-xray",
      label: "View 5-Layer Site Audit",
      hint: "Technical crawlability & optional 3D stack",
      icon: Layers,
      run: () => setActiveWorkspace("xray"),
    },
    {
      id: "ws-outreach",
      label: "Open Citation Outreach CRM",
      hint: "Track & pitch third-party citations",
      icon: Send,
      run: () => setActiveWorkspace("outreach"),
    },
    {
      id: "ws-trends",
      label: "View Engine Parity & Trends",
      hint: "Gemini / Perplexity / OpenAI history",
      icon: TrendingUp,
      run: () => setActiveWorkspace("trends"),
    },
    {
      id: "ws-fixes",
      label: "Open action plan",
      hint: "/llms.txt, JSON-LD & Q&A diffs",
      icon: FileCode2,
      run: () => setActiveWorkspace("fixes"),
    },
    {
      id: "toggle-dim",
      label: `Switch to ${renderDimension === "3d" ? "2D Table" : "3D WebGL"} Mode`,
      hint: "Accessibility / performance toggle",
      icon: Box,
      run: () => setRenderDimension(renderDimension === "3d" ? "2d" : "3d"),
    },
    {
      id: "toggle-theme",
      label: `Switch to ${theme === "light" ? "Dark" : "Light"} Workspace Theme`,
      hint: "Quiet Intelligence palette",
      icon: theme === "light" ? Moon : Sun,
      run: () => setTheme(theme === "light" ? "dark" : "light"),
    },
    {
      id: "open-example",
      label: "Open example report",
      hint: "Sample data for a fictional brand",
      icon: Sparkles,
      run: async () => {
        const data = await fetchSandbox();
        setReportAndGraph(data.report, data.graph);
      },
    },
  ].filter((a) => !q || a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q));

  const filteredHistory = history.filter(
    (h) => !q || h.brand_name.toLowerCase().includes(q) || h.url.toLowerCase().includes(q),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-24 backdrop-blur-[2px]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-[12px] border border-line bg-surface shadow-quiet-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
          <Search className="h-4 w-4 text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to workspace, load saved scan, or run command..."
            className="w-full bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
          />
          <span className="rounded-[6px] border border-line px-1.5 py-0.5 font-mono text-[10px] text-muted">
            ESC
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 text-xs">
          <div className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted">
            Commands
          </div>
          {actions.map(({ id, label, hint, icon: Icon, run }) => (
            <button
              key={id}
              type="button"
              onClick={async () => {
                setOpen(false);
                await run();
              }}
              className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left text-ink transition-colors hover:bg-subtle"
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-3.5 w-3.5 text-accent" />
                <span className="font-medium">{label}</span>
              </span>
              <span className="text-[11px] text-ink-2">{hint}</span>
            </button>
          ))}

          {filteredHistory.length > 0 && (
            <>
              <div className="mt-2 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted">
                Saved Scans
              </div>
              {filteredHistory.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={async () => {
                    setOpen(false);
                    const data = await fetchScanWithGraph(item.id);
                    setReportAndGraph(data.report, data.graph);
                  }}
                  className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left text-ink transition-colors hover:bg-subtle"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <History className="h-3.5 w-3.5 shrink-0 text-muted" />
                    <span className="truncate font-medium">{item.brand_name}</span>
                    <span className="truncate text-[11px] text-ink-2">{item.url}</span>
                  </span>
                  <span className="ml-2 shrink-0 font-mono text-[11px] text-accent">
                    {item.overall_score}/100
                  </span>
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
