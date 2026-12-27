"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { AnswersView } from "@/components/hud/AnswersView";
import { AppSidebar } from "@/components/hud/AppSidebar";
import { CommandBar } from "@/components/hud/CommandBar";
import { FirstAuditView } from "@/components/hud/FirstAuditView";
import { FixesStudio } from "@/components/hud/FixesStudio";
import { LiveScanView } from "@/components/hud/LiveScanView";
import { LensGuide } from "@/components/lens/LensGuide";
import { OutreachBoard } from "@/components/hud/OutreachBoard";
import { OverviewView } from "@/components/hud/OverviewView";
import { ScanModal } from "@/components/hud/ScanModal";
import { SiteAuditView } from "@/components/hud/SiteAuditView";
import { TopBar } from "@/components/hud/TopBar";
import { TrendsView } from "@/components/hud/TrendsView";
import { SkeletonTableRows, SkeletonTileRow } from "@/components/hud/ui/Skeleton";
import { ToastViewport } from "@/components/hud/ui/Toast";
import { UpgradeModal } from "@/components/hud/UpgradeModal";
import { EXAMPLE_SCAN_ID, fetchHealth, fetchHistory, fetchMe, fetchSandbox, fetchScanWithGraph, getStoredToken } from "@/lib/api";
import { hydrateScanPrefillFromSession, useAiseoStore, type ActiveWorkspace } from "@/store/useAiseoStore";
import type { ActionCategory } from "@/types/aiseo";

const TAB_ALIASES: Record<string, ActiveWorkspace> = {
  overview: "overview",
  answers: "constellation",
  constellation: "constellation",
  audit: "xray",
  xray: "xray",
  plan: "fixes",
  fixes: "fixes",
  outreach: "outreach",
  trends: "trends",
};

const CANONICAL_TAB_SLUG: Record<ActiveWorkspace, string> = {
  overview: "overview",
  constellation: "answers",
  xray: "audit",
  fixes: "plan",
  outreach: "outreach",
  trends: "trends",
};

const VALID_FIX_ITEMS = new Set<ActionCategory>([
  "crawlers",
  "llms_txt",
  "schema",
  "content",
  "rendering",
]);

function guessBrandFromUrl(raw: string): string {
  try {
    const withProto = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
    const host = new URL(withProto).hostname.replace(/^www\./i, "");
    const first = host.split(".")[0] ?? "";
    return first ? first.charAt(0).toUpperCase() + first.slice(1) : "";
  } catch {
    return "";
  }
}

function WorkspaceShell() {
  const searchParams = useSearchParams();
  const theme = useAiseoStore((s) => s.theme);
  const report = useAiseoStore((s) => s.report);
  const graph = useAiseoStore((s) => s.graph);
  const activeWorkspace = useAiseoStore((s) => s.activeWorkspace);
  const requestedFixItem = useAiseoStore((s) => s.requestedFixItem);
  const liveScanOpen = useAiseoStore((s) => s.liveScanOpen);
  const user = useAiseoStore((s) => s.user);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const openFixItem = useAiseoStore((s) => s.openFixItem);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);
  const setUpgradeModal = useAiseoStore((s) => s.setUpgradeModal);
  const setScanPrefill = useAiseoStore((s) => s.setScanPrefill);
  const setHealth = useAiseoStore((s) => s.setHealth);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);
  const setHistory = useAiseoStore((s) => s.setHistory);
  const setReducedMotion = useAiseoStore((s) => s.setReducedMotion);

  const [bootError, setBootError] = useState<string | null>(null);
  const [noScans, setNoScans] = useState(false);
  const [quotaBannerDismissed, setQuotaBannerDismissed] = useState(false);
  const router = useRouter();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [activeWorkspace]);

  useEffect(() => {
    const rawTab = searchParams.get("tab")?.toLowerCase() ?? "";
    const resolvedTab = TAB_ALIASES[rawTab];
    const itemParam = searchParams.get("item") as ActionCategory | null;
    if (resolvedTab === "fixes" && itemParam && VALID_FIX_ITEMS.has(itemParam)) {
      openFixItem(itemParam);
    } else if (resolvedTab) {
      setActiveWorkspace(resolvedTab);
    }
  }, [searchParams, setActiveWorkspace, openFixItem]);

  // One-time: motion preference, backend health, scan history.
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(media.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    media.addEventListener("change", onChange);

    const token = getStoredToken();
    if (token) {
      fetchMe(token)
        .then((u) => useAiseoStore.getState().setAuthSession(token, u))
        .catch(() => useAiseoStore.getState().setAuthSession(null, null));
    }

    Promise.all([fetchHealth(), fetchHistory()])
      .then(([healthData, historyData]) => {
        setHealth(healthData);
        setHistory(historyData);
      })
      .catch((err) => {
        setBootError(err instanceof Error ? err.message : "Could not reach FastAPI backend on port 8000.");
      });

    return () => media.removeEventListener("change", onChange);
  }, [setHealth, setHistory, setReducedMotion]);

  // Show the scan named in the URL; otherwise the latest scan. Never default to the example.
  const scanParam = searchParams.get("scan");
  useEffect(() => {
    if (scanParam && useAiseoStore.getState().report?.id === scanParam) return; // URL just caught up
    let cancelled = false;
    (async () => {
      try {
        let id = scanParam;
        if (!id) {
          const historyData = await fetchHistory();
          if (cancelled) return;
          if (historyData.length === 0) {
            setNoScans(true);
            return;
          }
          id = historyData[0].id;
        }
        const data = id === EXAMPLE_SCAN_ID ? await fetchSandbox() : await fetchScanWithGraph(id);
        if (cancelled) return;
        setNoScans(false);
        setReportAndGraph(data.report, data.graph);
      } catch (err) {
        if (!cancelled) {
          setBootError(err instanceof Error ? err.message : "Could not load this scan.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scanParam, setReportAndGraph]);

  // Prefill onboarding / ScanModal when arriving from Hero or Signup (?url=...),
  // or restore any unsent sessionStorage prefill across page reloads.
  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setScanModalOpen(true);
      const url = new URL(window.location.href);
      url.searchParams.delete("new");
      window.history.replaceState(window.history.state, "", url);
    }
  }, [searchParams, setScanModalOpen]);

  const urlParam = searchParams.get("url");
  useEffect(() => {
    if (urlParam) {
      setScanPrefill({ url: urlParam, brand: guessBrandFromUrl(urlParam) });
      if (useAiseoStore.getState().report) {
        setScanModalOpen(true);
      }
      const params = new URLSearchParams(window.location.search);
      params.delete("url");
      params.delete("new");
      const qs = params.toString();
      router.replace(qs ? `/workspace?${qs}` : "/workspace", { scroll: false });
      return;
    }
    if (!useAiseoStore.getState().scanPrefill) {
      const stored = hydrateScanPrefillFromSession();
      if (stored) {
        setScanPrefill(stored);
      }
    }
  }, [urlParam, setScanPrefill, setScanModalOpen, router]);

  // Keep the address bar in sync with what's on screen, so refresh and shared links work.
  const reportId = report?.id;
  useEffect(() => {
    if (!reportId || liveScanOpen) return;
    const params = new URLSearchParams(window.location.search);
    const canonicalTab = CANONICAL_TAB_SLUG[activeWorkspace];
    const desiredItem = activeWorkspace === "fixes" ? requestedFixItem : null;
    if (
      params.get("scan") === reportId &&
      params.get("tab") === canonicalTab &&
      (params.get("item") ?? null) === desiredItem &&
      !params.has("url")
    ) {
      return;
    }
    params.delete("url");
    if (activeWorkspace !== "trends" || params.get("scan") !== reportId) {
      params.delete("after");
      params.delete("kind");
    }
    params.set("scan", reportId);
    params.set("tab", canonicalTab);
    if (desiredItem) params.set("item", desiredItem);
    else params.delete("item");
    router.replace(`/workspace?${params.toString()}`, { scroll: false });
  }, [reportId, activeWorkspace, requestedFixItem, liveScanOpen, router]);

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <CommandBar />
        <ScanModal />

        {user &&
          user.monthly_scan_quota > 0 &&
          user.scans_used_this_month / user.monthly_scan_quota >= 0.8 &&
          !quotaBannerDismissed && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-warning/30 bg-warning-subtle/40 px-4 py-2 text-body-sm text-ink sm:px-6">
              <span>
                You&apos;ve used{" "}
                <strong className="font-semibold tabular-nums">
                  {user.scans_used_this_month} of {user.monthly_scan_quota}
                </strong>{" "}
                monthly scans on your <span className="capitalize">{user.plan_tier}</span> plan.
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setUpgradeModal({
                      open: true,
                      requiredPlan: user.plan_tier === "free" ? "starter" : "growth",
                      reason: "Upgrade your plan for higher monthly scan and AI check limits.",
                    })
                  }
                  className="font-medium text-accent-ink hover:underline"
                >
                  Upgrade plan →
                </button>
                <button
                  type="button"
                  onClick={() => setQuotaBannerDismissed(true)}
                  className="text-caption text-muted hover:text-ink"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

        {bootError && (
          <div className="m-4 flex flex-wrap items-center justify-between gap-3 rounded-card border border-error/30 bg-error-subtle p-4 text-body-sm text-error-ink sm:m-6">
            <span>Can&apos;t reach the OpticGEO service.</span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[32px] rounded-btn border border-line bg-surface px-3 text-body-sm font-medium text-ink hover:bg-neutral-subtle"
            >
              Retry
            </button>
          </div>
        )}

        {liveScanOpen ? (
          <main key="live-scan" className="flex-1 overflow-y-auto bg-canvas pb-16 md:pb-0">
            <LiveScanView />
          </main>
        ) : noScans && !report ? (
          <main className="flex-1 overflow-y-auto bg-canvas pb-16 md:pb-0">
            <FirstAuditView />
          </main>
        ) : !report || !graph ? (
          !bootError && (
            <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
              <SkeletonTileRow />
              <SkeletonTableRows rows={5} />
            </main>
          )
        ) : (
          <main className="flex flex-1 flex-col overflow-hidden pb-16 md:pb-0">
            {activeWorkspace === "overview" && (
              <div key="overview" className="flex-1 overflow-y-auto bg-canvas">
                <OverviewView />
              </div>
            )}

            {activeWorkspace === "constellation" && (
              <div key="constellation" className="flex-1 overflow-y-auto bg-canvas">
                <AnswersView report={report} />
              </div>
            )}

            {activeWorkspace === "xray" && (
              <div key="xray" className="flex-1 overflow-y-auto bg-canvas">
                <SiteAuditView report={report} />
              </div>
            )}

            {activeWorkspace === "outreach" && (
              <div key="outreach" className="flex-1 overflow-y-auto bg-canvas">
                <OutreachBoard report={report} />
              </div>
            )}

            {activeWorkspace === "trends" && (
              <div key="trends" className="flex-1 overflow-y-auto bg-canvas">
                <TrendsView report={report} />
              </div>
            )}

            {activeWorkspace === "fixes" && (
              <div key="fixes" className="flex-1 overflow-y-auto bg-canvas">
                <FixesStudio report={report} />
              </div>
            )}
          </main>
        )}
        <UpgradeModal />
        <LensGuide />
        <ToastViewport />
      </div>
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas text-xs text-muted">
          Initializing workspace...
        </div>
      }
    >
      <WorkspaceShell />
    </Suspense>
  );
}
