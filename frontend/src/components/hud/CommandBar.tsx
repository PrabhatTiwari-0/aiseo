"use client";

import {
  Box,
  CheckSquare,
  Compass,
  FileSearch,
  History,
  Keyboard,
  MessageSquareText,
  Moon,
  Plus,
  Search,
  Send,
  Sparkles,
  Sun,
  TrendingUp,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Dialog } from "@/components/ui/Dialog";
import { fetchSandbox, fetchScanWithGraph } from "@/lib/api";
import { useAiseoStore, type ActiveWorkspace } from "@/store/useAiseoStore";

const SHORTCUTS: Array<{ keys: string; label: string }> = [
  { keys: "g o", label: "Go to Overview" },
  { keys: "g a", label: "Go to AI answers" },
  { keys: "g t", label: "Go to Trends" },
  { keys: "g s", label: "Go to Site audit" },
  { keys: "g p", label: "Go to Action plan" },
  { keys: "g r", label: "Go to Outreach" },
  { keys: "j / k", label: "Next / previous row" },
  { keys: "Enter / Esc", label: "Open / close details" },
  { keys: "v", label: "Verify focused fix" },
  { keys: "c", label: "Copy focused fix code" },
  { keys: "n", label: "New scan" },
  { keys: "[", label: "Collapse sidebar" },
  { keys: "?", label: "Show shortcuts" },
];

const G_NAV_MAP: Record<string, ActiveWorkspace> = {
  o: "overview",
  a: "constellation",
  t: "trends",
  s: "xray",
  p: "fixes",
  r: "outreach",
};

export function CommandBar() {
  const open = useAiseoStore((s) => s.commandOpen);
  const setOpen = useAiseoStore((s) => s.setCommandOpen);
  const history = useAiseoStore((s) => s.history);
  const theme = useAiseoStore((s) => s.theme);
  const setTheme = useAiseoStore((s) => s.setTheme);
  const renderDimension = useAiseoStore((s) => s.renderDimension);
  const activeWorkspace = useAiseoStore((s) => s.activeWorkspace);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setRenderDimension = useAiseoStore((s) => s.setRenderDimension);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);

  const [query, setQuery] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const gPrefixTime = useRef<number>(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!useAiseoStore.getState().commandOpen);
        return;
      }
      if (e.key === "Escape") {
        if (useAiseoStore.getState().commandOpen) setOpen(false);
        if (helpOpen) setHelpOpen(false);
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const k = e.key.toLowerCase();
      const now = Date.now();
      if (now - gPrefixTime.current < 900 && G_NAV_MAP[k]) {
        e.preventDefault();
        gPrefixTime.current = 0;
        const state = useAiseoStore.getState();
        if (state.liveScanOpen && !state.isScanning) state.closeLiveScan();
        state.setActiveWorkspace(G_NAV_MAP[k]);
        return;
      }
      if (k === "g") {
        gPrefixTime.current = now;
        return;
      }
      if (k === "n") {
        e.preventDefault();
        setScanModalOpen(true);
        return;
      }
      if (e.key === "?") {
        e.preventDefault();
        setHelpOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [helpOpen, setOpen, setScanModalOpen]);

  const q = query.trim().toLowerCase();

  const actions = [
    {
      id: "new-scan",
      label: "New scan",
      shortcut: "n",
      icon: Plus,
      run: () => setScanModalOpen(true),
    },
    {
      id: "ws-overview",
      label: "Overview",
      shortcut: "g o",
      icon: Compass,
      run: () => setActiveWorkspace("overview"),
    },
    {
      id: "ws-constellation",
      label: "AI answers",
      shortcut: "g a",
      icon: MessageSquareText,
      run: () => setActiveWorkspace("constellation"),
    },
    {
      id: "ws-trends",
      label: "Trends",
      shortcut: "g t",
      icon: TrendingUp,
      run: () => setActiveWorkspace("trends"),
    },
    {
      id: "ws-xray",
      label: "Site audit",
      shortcut: "g s",
      icon: FileSearch,
      run: () => setActiveWorkspace("xray"),
    },
    {
      id: "ws-fixes",
      label: "Action plan",
      shortcut: "g p",
      icon: CheckSquare,
      run: () => setActiveWorkspace("fixes"),
    },
    {
      id: "ws-outreach",
      label: "Outreach",
      shortcut: "g r",
      icon: Send,
      run: () => setActiveWorkspace("outreach"),
    },
    ...(activeWorkspace === "constellation" || activeWorkspace === "xray"
      ? [
          {
            id: "toggle-dim",
            label:
              activeWorkspace === "constellation"
                ? renderDimension === "3d"
                  ? "Show answers table"
                  : "Show 3D orbit"
                : renderDimension === "3d"
                  ? "Show audit list"
                  : "Show 3D stack",
            shortcut: "",
            icon: Box,
            run: () => setRenderDimension(renderDimension === "3d" ? "2d" : "3d"),
          },
        ]
      : []),
    {
      id: "toggle-theme",
      label: `Switch to ${theme === "light" ? "dark" : "light"} theme`,
      shortcut: "",
      icon: theme === "light" ? Moon : Sun,
      run: () => setTheme(theme === "light" ? "dark" : "light"),
    },
    {
      id: "open-example",
      label: "Load example report",
      shortcut: "",
      icon: Sparkles,
      run: async () => {
        const data = await fetchSandbox();
        setReportAndGraph(data.report, data.graph);
      },
    },
    {
      id: "shortcuts",
      label: "Keyboard shortcuts",
      shortcut: "?",
      icon: Keyboard,
      run: () => setHelpOpen(true),
    },
  ].filter((a) => !q || a.label.toLowerCase().includes(q) || a.shortcut.includes(q));

  const filteredHistory = history.filter(
    (h) => !q || h.brand_name.toLowerCase().includes(q) || h.url.toLowerCase().includes(q),
  );

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-24 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-card border border-line bg-surface shadow-quiet-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <Search className="h-4 w-4 text-muted" aria-hidden />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to view, load scan, or run command..."
                className="w-full bg-transparent text-body text-ink placeholder:text-muted focus:outline-none"
              />
              <span className="rounded-control border border-line px-1.5 py-0.5 font-mono text-caption text-muted">
                Esc
              </span>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              <div className="px-2 py-1 text-caption text-muted">Commands</div>
              {actions.map(({ id, label, shortcut, icon: Icon, run }) => (
                <button
                  key={id}
                  type="button"
                  onClick={async () => {
                    setOpen(false);
                    await run();
                  }}
                  className="flex min-h-[36px] w-full items-center justify-between rounded-control px-3 py-1.5 text-left text-body-sm text-ink transition-colors hover:bg-neutral-subtle"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-accent-ink" aria-hidden />
                    <span className="font-medium">{label}</span>
                  </span>
                  {shortcut && (
                    <kbd className="rounded-control border border-line bg-canvas px-1.5 py-0.5 font-mono text-caption text-muted">
                      {shortcut}
                    </kbd>
                  )}
                </button>
              ))}

              {filteredHistory.length > 0 && (
                <>
                  <div className="mt-2 px-2 py-1 text-caption text-muted">Saved scans</div>
                  {filteredHistory.slice(0, 6).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={async () => {
                        setOpen(false);
                        const data = await fetchScanWithGraph(item.id);
                        setReportAndGraph(data.report, data.graph);
                      }}
                      className="flex min-h-[36px] w-full items-center justify-between rounded-control px-3 py-1.5 text-left text-body-sm text-ink transition-colors hover:bg-neutral-subtle"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <History className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                        <span className="truncate font-medium">{item.brand_name}</span>
                        <span className="truncate text-caption text-ink-2">{item.url}</span>
                      </span>
                      <span className="ml-2 shrink-0 font-mono text-caption tabular-nums text-accent-ink">
                        {item.overall_score}/100
                      </span>
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Keyboard shortcuts"
        description="Navigate the workspace without touching the mouse."
      >
        <div className="divide-y divide-line">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="flex min-h-[36px] items-center justify-between py-1.5 text-body-sm">
              <span className="text-ink">{s.label}</span>
              <kbd className="rounded-control border border-line bg-canvas px-2 py-0.5 font-mono text-caption text-ink-2">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </Dialog>
    </>
  );
}
