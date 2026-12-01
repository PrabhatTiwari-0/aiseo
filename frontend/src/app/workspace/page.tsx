"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { Citation2DFallback } from "@/components/hud/Citation2DFallback";
import { CommandBar } from "@/components/hud/CommandBar";
import { FirstAuditView } from "@/components/hud/FirstAuditView";
import { FixesStudio } from "@/components/hud/FixesStudio";
import { LeftRail } from "@/components/hud/LeftRail";
import { LiveScanView } from "@/components/hud/LiveScanView";
import { NodeInspectorDrawer } from "@/components/hud/NodeInspectorDrawer";
import { OutreachBoard } from "@/components/hud/OutreachBoard";
import { OverviewView } from "@/components/hud/OverviewView";
import { PromptSimulatorBar } from "@/components/hud/PromptSimulatorBar";
import { ScanModal } from "@/components/hud/ScanModal";
import { SiteXRayChecklist } from "@/components/hud/SiteXRayChecklist";
import { TopBar } from "@/components/hud/TopBar";
import { TrendsView } from "@/components/hud/TrendsView";
import { XRayInspectorPanel } from "@/components/hud/XRayInspectorPanel";
import {
  DynamicAnswerOrbit,
  DynamicSiteXRayStack,
} from "@/components/three/DynamicScenes";
import { WebGLGuard } from "@/components/three/WebGLGuard";
import { EXAMPLE_SCAN_ID, fetchHealth, fetchHistory, fetchSandbox, fetchScanWithGraph } from "@/lib/api";
import { useAiseoStore, type ActiveWorkspace } from "@/store/useAiseoStore";

const VALID_TABS = new Set<ActiveWorkspace>([
  "overview",
  "constellation",
  "xray",
  "outreach",
  "trends",
  "fixes",
]);

function WorkspaceShell() {
  const searchParams = useSearchParams();
  const theme = useAiseoStore((s) => s.theme);
  const report = useAiseoStore((s) => s.report);
  const graph = useAiseoStore((s) => s.graph);
  const activeWorkspace = useAiseoStore((s) => s.activeWorkspace);
  const renderDimension = useAiseoStore((s) => s.renderDimension);
  const liveScanOpen = useAiseoStore((s) => s.liveScanOpen);
  const triggerCameraPreset = useAiseoStore((s) => s.triggerCameraPreset);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setHealth = useAiseoStore((s) => s.setHealth);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);
  const setHistory = useAiseoStore((s) => s.setHistory);
  const setReducedMotion = useAiseoStore((s) => s.setReducedMotion);

  const [bootError, setBootError] = useState<string | null>(null);
  const [noScans, setNoScans] = useState(false);
  const router = useRouter();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const tabParam = searchParams.get("tab") as ActiveWorkspace | null;
    if (tabParam && VALID_TABS.has(tabParam)) {
      setActiveWorkspace(tabParam);
    }
  }, [searchParams, setActiveWorkspace]);

  // One-time: motion preference, backend health, scan history.
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(media.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    media.addEventListener("change", onChange);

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

  // Keep the address bar in sync with what's on screen, so refresh and shared links work.
  const reportId = report?.id;
  useEffect(() => {
    if (!reportId) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("scan") === reportId && params.get("tab") === activeWorkspace) return;
    params.set("scan", reportId);
    params.set("tab", activeWorkspace);
    router.replace(`/workspace?${params.toString()}`, { scroll: false });
  }, [reportId, activeWorkspace, router]);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <TopBar />
      <CommandBar />
      <ScanModal />

      {bootError && (
        <div className="m-6 rounded-[10px] border border-error/30 bg-error/10 p-4 text-[13px] text-error">
          <strong>Backend connection error:</strong> {bootError}. Start FastAPI with{" "}
          <code className="font-mono">uv run uvicorn app.main:app --reload --port 8000</code>.
        </div>
      )}

      {liveScanOpen ? (
        <main className="flex-1 overflow-y-auto bg-canvas">
          <LiveScanView />
        </main>
      ) : noScans && !report ? (
        <main className="flex-1 overflow-y-auto bg-canvas">
          <FirstAuditView />
        </main>
      ) : !report || !graph ? (
        !bootError && (
          <div className="flex flex-1 items-center justify-center font-mono text-xs text-muted">
            Loading workspace...
          </div>
        )
      ) : (
        <main className="flex flex-1 flex-col overflow-hidden">
          {report.id === EXAMPLE_SCAN_ID && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle px-4 py-2 text-[13px] text-ink">
              <span>
                <strong className="font-semibold">Example report:</strong> sample data for a fictional brand, to
                show what a finished audit looks like.
              </span>
              <button
                type="button"
                onClick={() => useAiseoStore.getState().setScanModalOpen(true)}
                className="rounded-[6px] bg-accent px-2.5 py-1 text-[12px] font-medium text-accent-fg hover:bg-accent-hover"
              >
                Run your own audit
              </button>
            </div>
          )}
          {activeWorkspace === "overview" && (
            <div className="flex-1 overflow-y-auto bg-canvas">
              <OverviewView />
            </div>
          )}

          {activeWorkspace === "constellation" && (
            <div className="flex flex-1 flex-col lg:h-[calc(100vh-57px)] lg:flex-row">
              <LeftRail />

              <div className="relative min-h-[500px] w-full flex-1 bg-canvas lg:min-h-0">
                {renderDimension === "3d" ? (
                  <>
                    <div className="absolute inset-0">
                      <WebGLGuard fallback={<Citation2DFallback report={report} graph={graph} />}>
                        <DynamicAnswerOrbit report={report} />
                      </WebGLGuard>
                    </div>

                    <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-end justify-between gap-2 sm:inset-x-4 sm:bottom-4 sm:gap-3">
                      <div className="pointer-events-auto flex items-center gap-1 rounded-[8px] border border-line bg-surface/95 p-1 shadow-quiet backdrop-blur-md">
                        {(["iso", "top", "reset"] as const).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => triggerCameraPreset(preset)}
                            className="rounded-[6px] px-2.5 py-1 font-mono text-[11px] uppercase text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>

                      <PromptSimulatorBar />
                    </div>
                  </>
                ) : (
                  <Citation2DFallback report={report} graph={graph} />
                )}
              </div>

              <NodeInspectorDrawer />
            </div>
          )}

          {activeWorkspace === "xray" && (
            <div className="flex flex-1 flex-col lg:h-[calc(100vh-57px)] lg:flex-row">
              <LeftRail />

              <div className="relative min-h-[500px] w-full flex-1 bg-canvas lg:min-h-0">
                {renderDimension === "3d" ? (
                  <div className="absolute inset-0">
                    <WebGLGuard
                      fallback={
                        <div className="flex h-full items-center justify-center p-6 text-[13px] text-ink-2">
                          WebGL unavailable — inspect all 5 layers using the numbered selector on the right.
                        </div>
                      }
                    >
                      <DynamicSiteXRayStack report={report} />
                    </WebGLGuard>
                  </div>
                ) : (
                  <SiteXRayChecklist audit={report.technical_audit} />
                )}
              </div>

              <XRayInspectorPanel audit={report.technical_audit} />
            </div>
          )}

          {activeWorkspace === "outreach" && (
            <div className="flex-1 overflow-y-auto bg-canvas">
              <OutreachBoard report={report} />
            </div>
          )}

          {activeWorkspace === "trends" && (
            <div className="flex-1 overflow-y-auto bg-canvas">
              <TrendsView report={report} />
            </div>
          )}

          {activeWorkspace === "fixes" && (
            <div className="flex-1 overflow-y-auto bg-canvas">
              <FixesStudio report={report} />
            </div>
          )}
        </main>
      )}
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas font-mono text-xs text-muted">
          Initializing workspace...
        </div>
      }
    >
      <WorkspaceShell />
    </Suspense>
  );
}
