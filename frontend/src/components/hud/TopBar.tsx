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

import { EXAMPLE_SCAN_ID } from "@/lib/api";
import { useAiseoStore, type ActiveWorkspace } from "@/store/useAiseoStore";

const NAV_ITEMS: Array<{ id: ActiveWorkspace; label: string; icon: typeof Network }> = [
  { id: "overview", label: "Overview", icon: Compass },
  { id: "constellation", label: "AI Answers", icon: Network },
  { id: "xray", label: "Site Audit", icon: Layers },
  { id: "fixes", label: "Action Plan", icon: FileCode2 },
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
  const liveScanOpen = useAiseoStore((s) => s.liveScanOpen);
  const isScanning = useAiseoStore((s) => s.isScanning);
  const scanTarget = useAiseoStore((s) => s.scanTarget);
  const scanError = useAiseoStore((s) => s.scanError);
  const closeLiveScan = useAiseoStore((s) => s.closeLiveScan);

  // While the live scan view is open it covers the tabs' content, so the bar describes the
  // scan instead of the previously loaded report.
  const showingLiveScan = liveScanOpen && Boolean(scanTarget);
  const has3DView =
    !showingLiveScan && (activeWorkspace === "constellation" || activeWorkspace === "xray");

  const openTab = (id: ActiveWorkspace) => {
    if (showingLiveScan) {
      if (isScanning) return;
      closeLiveScan();
    }
    setActiveWorkspace(id);
  };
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

        {showingLiveScan && scanTarget ? (
          <div className="hidden items-center gap-2 text-xs sm:flex" role="status">
            <span className="max-w-[14rem] truncate font-medium text-ink">{scanTarget.brandName}</span>
            {isScanning ? (
              <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-accent/30 bg-accent/10 px-1.5 py-0.5 font-mono text-[11px] tracking-wider text-accent">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden />
                SCANNING
              </span>
            ) : scanError ? (
              <span className="rounded-[6px] border border-error/30 bg-error/10 px-1.5 py-0.5 font-mono text-[11px] tracking-wider text-error">
                FAILED
              </span>
            ) : (
              <span className="rounded-[6px] border border-success/30 bg-success/10 px-1.5 py-0.5 font-mono text-[11px] tracking-wider text-success">
                COMPLETE
              </span>
            )}
          </div>
        ) : report ? (
          <div className="hidden items-center gap-2 text-xs xl:flex">
            <span className="font-medium text-ink">{report.brand_name}</span>
            {report.id === EXAMPLE_SCAN_ID ? (
              <span
                className="rounded-[6px] border border-line bg-subtle px-1.5 py-0.5 font-mono text-[11px] tracking-wider text-ink-2"
                title="Sample data for a fictional brand"
              >
                EXAMPLE REPORT
              </span>
            ) : report.visibility.mode === "demo" ? (
              <span
                className="rounded-[6px] border border-warning/40 bg-warning/10 px-1.5 py-0.5 font-mono text-[11px] tracking-wider text-warning"
                title="AI answers in this report came from the demo engine, not real AI search"
              >
                SIMULATED
              </span>
            ) : (
              <span className="rounded-[6px] border border-line bg-subtle px-1.5 py-0.5 font-mono text-[11px] tracking-wider text-ink-2">
                GROUNDED
              </span>
            )}
          </div>
        ) : null}

        <nav
          className="flex items-center gap-0.5 rounded-[8px] border border-line bg-subtle p-0.5"
          aria-label="Workspace tabs"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = !showingLiveScan && activeWorkspace === id;
            const locked = showingLiveScan && isScanning;
            return (
              <button
                key={id}
                type="button"
                onClick={() => openTab(id)}
                disabled={locked}
                aria-current={active ? "page" : undefined}
                aria-label={label}
                title={locked ? "Available when the scan finishes" : label}
                className={`flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${
                  active
                    ? "bg-surface text-ink shadow-quiet"
                    : "text-ink-2 hover:text-ink disabled:hover:text-ink-2"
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
          <span className="font-mono text-[11px]">{hasLiveKey ? "API READY" : "DEMO / BYOK"}</span>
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
          <span className="font-mono text-[11px]">⌘K</span>
        </button>

        {report && !isScanning && (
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
