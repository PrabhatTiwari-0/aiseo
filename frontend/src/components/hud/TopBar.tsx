"use client";

import {
  Box,
  Command,
  Compass,
  Download,
  FileCode2,
  FileText,
  Layers,
  Moon,
  Network,
  PanelLeft,
  Plus,
  Send,
  Sun,
  Table2,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";

import { useAiseoStore, type ActiveWorkspace } from "@/store/useAiseoStore";

const NAV_ITEMS: Array<{ id: ActiveWorkspace; label: string; icon: typeof Network }> = [
  { id: "overview", label: "Overview", icon: Compass },
  { id: "constellation", label: "AI Answers", icon: Network },
  { id: "xray", label: "Site Audit", icon: Layers },
  { id: "fixes", label: "Fix Studio", icon: FileCode2 },
  { id: "outreach", label: "Outreach", icon: Send },
  { id: "trends", label: "Trends", icon: TrendingUp },
];

export function TopBar() {
  const theme = useAiseoStore((s) => s.theme);
  const setTheme = useAiseoStore((s) => s.setTheme);
  const health = useAiseoStore((s) => s.health);
  const report = useAiseoStore((s) => s.report);
  const activeWorkspace = useAiseoStore((s) => s.activeWorkspace);
  const renderDimension = useAiseoStore((s) => s.renderDimension);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setRenderDimension = useAiseoStore((s) => s.setRenderDimension);
  const setCommandOpen = useAiseoStore((s) => s.setCommandOpen);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);
  const setMobileSidebarOpen = useAiseoStore((s) => s.setMobileSidebarOpen);

  const has3DView = activeWorkspace === "constellation" || activeWorkspace === "xray";
  const hasLiveKey = Boolean(
    health?.gemini_configured || health?.perplexity_configured || health?.openai_configured,
  );

  return (
    <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/95 px-3 py-2 backdrop-blur-md sm:px-4">
      <div className="flex items-center gap-2.5">
        {has3DView && (
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open workspace sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-line bg-canvas text-ink-2 hover:text-ink lg:hidden"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        )}

        <Link href="/" className="flex items-center gap-2 focus-visible:outline-none">
          <div className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-line bg-canvas font-mono text-xs font-semibold text-accent">
            A
          </div>
          <span className="text-[14px] font-semibold tracking-tight text-ink">AISEO</span>
        </Link>

        <span className="hidden text-line sm:inline">/</span>

        {report && (
          <div className="hidden items-center gap-2 text-xs xl:flex">
            <span className="font-medium text-ink">{report.brand_name}</span>
            <span className="rounded-[6px] border border-line bg-subtle px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-ink-2">
              {report.id === "kova-sandbox"
                ? "SANDBOX"
                : report.visibility.mode === "demo"
                  ? "SIMULATED"
                  : "GROUNDED"}
            </span>
          </div>
        )}

        <nav
          className="flex items-center gap-0.5 rounded-[8px] border border-line bg-subtle p-0.5"
          aria-label="Workspace tabs"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeWorkspace === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveWorkspace(id)}
                className={`flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                  active
                    ? "bg-surface text-ink shadow-quiet"
                    : "text-ink-2 hover:text-ink"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? "text-accent" : ""}`} />
                <span className="hidden md:inline">{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <div className="hidden items-center gap-1.5 rounded-[6px] border border-line bg-canvas px-2 py-1 text-[11px] text-ink-2 2xl:flex">
          <span className={`h-1.5 w-1.5 rounded-full ${hasLiveKey ? "bg-success" : "bg-warning"}`} />
          <span className="font-mono text-[10px]">{hasLiveKey ? "API READY" : "DEMO / BYOK"}</span>
        </div>

        <button
          type="button"
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-line bg-canvas text-ink-2 transition-colors hover:text-ink"
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
          title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
        >
          {theme === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        </button>

        {has3DView && (
          <button
            type="button"
            onClick={() => setRenderDimension(renderDimension === "3d" ? "2d" : "3d")}
            className="flex h-8 items-center gap-1.5 rounded-[6px] border border-line bg-canvas px-2.5 text-xs font-medium text-ink-2 transition-colors hover:text-ink"
            title="Toggle 3D WebGL / 2D Accessible View"
          >
            {renderDimension === "3d" ? (
              <>
                <Table2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">2D</span>
              </>
            ) : (
              <>
                <Box className="h-3.5 w-3.5 text-accent" />
                <span className="hidden sm:inline">3D</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="hidden h-8 items-center gap-1.5 rounded-[6px] border border-line bg-canvas px-2.5 text-xs text-ink-2 transition-colors hover:text-ink sm:flex"
          aria-label="Open command bar"
        >
          <Command className="h-3.5 w-3.5" />
          <span className="font-mono text-[10px]">⌘K</span>
        </button>

        {report && (
          <>
            <a
              href={`/api/scans/${encodeURIComponent(report.id)}/report.pdf`}
              download
              className="hidden h-8 items-center gap-1.5 rounded-[6px] border border-line bg-canvas px-2.5 text-xs font-medium text-ink-2 transition-colors hover:text-ink sm:flex"
            >
              <FileText className="h-3.5 w-3.5 text-accent" />
              <span>PDF</span>
            </a>
            <a
              href={`/api/scans/${encodeURIComponent(report.id)}/report.md`}
              download
              className="hidden h-8 items-center gap-1.5 rounded-[6px] border border-line bg-canvas px-2.5 text-xs font-medium text-ink-2 transition-colors hover:text-ink lg:flex"
            >
              <Download className="h-3.5 w-3.5" />
              <span>.md</span>
            </a>
          </>
        )}

        <button
          type="button"
          onClick={() => setScanModalOpen(true)}
          className="flex h-8 items-center gap-1.5 rounded-[8px] bg-accent px-3 text-xs font-medium text-accent-fg shadow-quiet transition-colors duration-150 hover:bg-accent-hover"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Scan</span>
        </button>
      </div>
    </header>
  );
}
