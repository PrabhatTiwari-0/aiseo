"use client";

import {
  Check,
  ChevronDown,
  Command,
  Download,
  FileText,
  Lock,
  Moon,
  Plus,
  Share2,
  Sun,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { StatusPill } from "@/components/hud/ui/StatusPill";
import { LensMascot } from "@/components/lens/LensMascot";
import { useLens } from "@/components/lens/lensStore";
import { pushToast } from "@/components/hud/ui/Toast";
import {
  authHeaders,
  downloadScanReport,
  EXAMPLE_SCAN_ID,
  fetchSandbox,
  fetchScanWithGraph,
} from "@/lib/api";
import { useAiseoStore, type ActiveWorkspace } from "@/store/useAiseoStore";

const TAB_TITLES: Record<ActiveWorkspace, string> = {
  overview: "Overview",
  constellation: "AI answers",
  xray: "Site audit",
  fixes: "Action plan",
  outreach: "Outreach",
  trends: "Trends",
};

function shortDate(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(iso));
  } catch {
    return iso.slice(5, 10);
  }
}

export function TopBar() {
  const theme = useAiseoStore((s) => s.theme);
  const setTheme = useAiseoStore((s) => s.setTheme);
  const report = useAiseoStore((s) => s.report);
  const history = useAiseoStore((s) => s.history);
  const activeWorkspace = useAiseoStore((s) => s.activeWorkspace);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);
  const setCommandOpen = useAiseoStore((s) => s.setCommandOpen);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);
  const setUpgradeModal = useAiseoStore((s) => s.setUpgradeModal);
  const user = useAiseoStore((s) => s.user);
  const liveScanOpen = useAiseoStore((s) => s.liveScanOpen);
  const isScanning = useAiseoStore((s) => s.isScanning);
  const scanTarget = useAiseoStore((s) => s.scanTarget);
  const startTour = useLens((s) => s.startTour);

  const [dateMenuOpen, setDateMenuOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);

  const domain = useMemo(() => {
    if (!report?.url) return report?.brand_name ?? "Workspace";
    try {
      return new URL(report.url).hostname.replace(/^www\./i, "");
    } catch {
      return report.brand_name;
    }
  }, [report]);

  const brandScans = useMemo(() => {
    if (!report) return [];
    return history.filter((h) => h.brand_name.toLowerCase() === report.brand_name.toLowerCase());
  }, [history, report]);

  const [isPublic, setIsPublic] = useState<boolean | null>(null);
  const [sharing, setSharing] = useState(false);
  const [manualLink, setManualLink] = useState("");
  const sharePath = report && report.id !== EXAMPLE_SCAN_ID && user
    ? `/api/scans/${encodeURIComponent(report.id)}/share` : null;
  useEffect(() => {
    setIsPublic(null);
    setManualLink("");
    if (!exportOpen || !sharePath) return;
    const controller = new AbortController();
    fetch(sharePath, { headers: authHeaders(), cache: "no-store", signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!controller.signal.aborted) setIsPublic(data.is_public);
      })
      .catch(() => {
        if (!controller.signal.aborted) pushToast("Could not check sharing", { tone: "error" });
      });
    return () => controller.abort();
  }, [exportOpen, sharePath]);

  const handleShareScorecard = async (revoke = false) => {
    if (!report || !sharePath || sharing) return;
    setSharing(true);
    try {
      const res = await fetch(sharePath, {
        method: revoke ? "DELETE" : "POST", headers: authHeaders(),
      });
      if (!res.ok) throw new Error();
      setManualLink("");
      setIsPublic(!revoke);
      setSharedCopied(false);
      if (revoke) {
        pushToast("Sharing stopped. Your report is private.", { tone: "success" });
        return;
      }
      const url = `${window.location.origin}/r/${encodeURIComponent(report.id)}`;
      try {
        await navigator.clipboard.writeText(url);
        setSharedCopied(true);
        pushToast("Public link copied", { tone: "success" });
        setTimeout(() => setSharedCopied(false), 1800);
      } catch {
        setManualLink(url);
      }
    } catch {
      pushToast("Could not change sharing. Please try again.", { tone: "error" });
    } finally {
      setSharing(false);
    }
  };

  const handleExport = async (format: "pdf" | "md") => {
    if (!report) return;
    setExportOpen(false);
    if (format === "pdf" && !canPdfExport) {
      setUpgradeModal({
        open: true,
        requiredPlan: "growth",
        reason: "Client-ready PDF Gap Reports are included on Growth and Agency plans.",
      });
      return;
    }
    try {
      await downloadScanReport(report.id, format);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Export failed", { tone: "error" });
    }
  };

  const canPdfExport =
    report?.id === EXAMPLE_SCAN_ID || user?.plan_tier === "growth" || user?.plan_tier === "agency";

  const selectScan = async (id: string) => {
    const data = id === EXAMPLE_SCAN_ID ? await fetchSandbox() : await fetchScanWithGraph(id);
    setReportAndGraph(data.report, data.graph);
    setDateMenuOpen(false);
  };

  const showingLiveScan = liveScanOpen && Boolean(scanTarget);
  const pageLabel = showingLiveScan ? "Live scan" : TAB_TITLES[activeWorkspace];
  const latestScanId = brandScans[0]?.id;
  const hasPagePrimary = showingLiveScan || activeWorkspace === "fixes";

  return (
    <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface/95 px-4 backdrop-blur-md">
      {/* Left: breadcrumb, scan date selector, simulated/example badge */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex min-w-0 items-center gap-1.5 text-body-sm">
          <span className="truncate font-medium text-ink">
            {showingLiveScan && scanTarget ? scanTarget.brandName : domain}
          </span>
          <span className="hidden text-line sm:inline">/</span>
          <span className="hidden truncate text-ink-2 sm:inline">{pageLabel}</span>
        </div>

        {!showingLiveScan && report && (
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setDateMenuOpen((v) => !v)}
              className="inline-flex h-8 items-center gap-1 rounded-control border border-line bg-canvas px-2.5 text-body-sm text-ink-2 hover:text-ink"
            >
              <span className="tabular-nums">
                {shortDate(report.created_at)}
                {latestScanId === report.id ? " · latest" : ""}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden />
            </button>
            {dateMenuOpen && brandScans.length > 0 && (
              <div
                onMouseLeave={() => setDateMenuOpen(false)}
                className="absolute left-0 top-9 z-40 w-52 rounded-btn border border-line bg-surface p-1 shadow-quiet-lg"
              >
                {brandScans.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void selectScan(s.id)}
                    className={`flex min-h-[32px] w-full items-center justify-between rounded-control px-2.5 py-1 text-left text-body-sm hover:bg-neutral-subtle ${
                      s.id === report.id ? "bg-neutral-subtle font-medium text-ink" : "text-ink-2"
                    }`}
                  >
                    <span>
                      {shortDate(s.created_at)}
                      {idx === 0 ? " · latest" : ""}
                    </span>
                    <span className="font-mono text-caption tabular-nums text-muted">
                      {s.overall_score}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {!showingLiveScan && report && report.id === EXAMPLE_SCAN_ID && (
          <div className="hidden items-center gap-2 lg:flex">
            <StatusPill
              tone="simulated"
              title="Sample data for a fictional brand, to show what a finished audit looks like."
            >
              Example report
            </StatusPill>
            <button
              type="button"
              onClick={() => setScanModalOpen(true)}
              className="inline-flex min-h-[32px] items-center px-1.5 text-body-sm font-medium text-accent-ink hover:underline"
            >
              Run your own
            </button>
          </div>
        )}

      </div>

      {/* Right: theme, Command+K, Export menu, primary New scan CTA */}
      <div className="flex shrink-0 items-center gap-2">
        {report && !showingLiveScan && (
          <button
            type="button"
            onClick={() => startTour(true)}
            data-lens="lens-help"
            className="inline-flex h-8 w-8 items-center justify-center rounded-control border border-line bg-canvas transition-colors hover:bg-neutral-subtle"
            aria-label="Show me around"
            title="Show me around (tour with Lens)"
          >
            <LensMascot bare size={22} />
          </button>
        )}

        <button
          type="button"
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          className="inline-flex h-8 w-8 items-center justify-center rounded-control border border-line bg-canvas text-ink-2 transition-colors hover:text-ink"
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
          title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
        >
          {theme === "light" ? <Moon className="h-3.5 w-3.5" aria-hidden /> : <Sun className="h-3.5 w-3.5" aria-hidden />}
        </button>

        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="hidden h-8 items-center gap-1.5 rounded-control border border-line bg-canvas px-2.5 text-body-sm text-ink-2 transition-colors hover:text-ink sm:inline-flex"
          aria-label="Open command bar ⌘K"
        >
          <Command className="h-3.5 w-3.5" aria-hidden />
          <span className="font-mono text-caption">⌘K</span>
        </button>

        {report && !isScanning && (
          <div className="relative">
            <button
              type="button"
              aria-label="Export and sharing"
              aria-expanded={exportOpen}
              onClick={() => setExportOpen((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line bg-canvas px-2.5 text-body-sm font-medium text-ink-2 transition-colors hover:text-ink"
            >
              <Download className="h-3.5 w-3.5 text-accent-ink" aria-hidden />
              <span className="hidden sm:inline">{sharedCopied ? "Copied" : "Export"}</span>
              <ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden />
            </button>
            {exportOpen && (
              <div
                onKeyDown={(event) => { if (event.key === "Escape") setExportOpen(false); }}
                className="absolute right-0 top-9 z-40 w-44 rounded-btn border border-line bg-surface p-1 shadow-quiet-lg"
              >
                <button
                  type="button"
                  onClick={() => void handleExport("pdf")}
                  className="flex min-h-[32px] w-full items-center gap-2 rounded-control px-2.5 py-1.5 text-left text-body-sm text-ink hover:bg-neutral-subtle"
                >
                  <FileText className="h-3.5 w-3.5 text-accent-ink" aria-hidden />
                  <span>Export PDF</span>
                  {!canPdfExport && <Lock className="ml-auto h-3 w-3 text-muted" aria-hidden />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleExport("md")}
                  className="flex min-h-[32px] w-full items-center gap-2 rounded-control px-2.5 py-1.5 text-left text-body-sm text-ink hover:bg-neutral-subtle"
                >
                  <Download className="h-3.5 w-3.5 text-muted" aria-hidden />
                  <span>Download .md</span>
                </button>
                {sharePath && (
                  <>
                    <button type="button" disabled={sharing || isPublic === null} onClick={() => void handleShareScorecard()}
                      className="flex min-h-10 w-full items-center gap-2 rounded-control px-2.5 text-left text-body-sm text-ink hover:bg-neutral-subtle">
                      <Share2 className="h-4 w-4 text-accent-ink" aria-hidden />
                      {isPublic === null ? "Checking…" : isPublic ? "Copy public link" : "Make public & copy"}
                    </button>
                    {isPublic && manualLink && (
                      <label className="block p-2 text-caption text-ink-2">Copy public link
                        <input readOnly value={manualLink} onFocus={event => event.target.select()}
                          className="mt-1 w-full rounded-control border border-line bg-canvas p-1 text-body-sm text-ink" />
                      </label>
                    )}
                    {isPublic && <button type="button" disabled={sharing} onClick={() => void handleShareScorecard(true)}
                      className="flex min-h-10 w-full items-center gap-2 rounded-control px-2.5 text-body-sm text-ink hover:bg-neutral-subtle">
                      <Lock className="h-4 w-4" aria-hidden /> Stop sharing
                    </button>}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setScanModalOpen(true)}
          aria-label="New scan"
          title="New scan"
          className={`inline-flex h-8 items-center gap-1.5 rounded-btn px-3 text-body-sm font-medium transition-colors ${
            hasPagePrimary
              ? "border border-line bg-canvas text-ink hover:bg-neutral-subtle"
              : "bg-accent-solid text-white hover:bg-accent-hover dark:text-accent-fg"
          }`}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          <span className="hidden sm:inline">New scan</span>
        </button>
      </div>
    </header>
  );
}
