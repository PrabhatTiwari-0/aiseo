"use client";

import { useCallback } from "react";

import { fetchHistory, streamScan } from "@/lib/api";
import { useAiseoStore, type ScanStep } from "@/store/useAiseoStore";
import type { ScanRequestPayload } from "@/types/aiseo";

// One scan at a time across the whole workspace, so the controller lives at module scope
// rather than per-component (the Overview form and the Advanced modal share it).
let activeController: AbortController | null = null;

const KNOWN_STEPS: ScanStep[] = ["audit", "visibility", "fixes"];

/**
 * Runs a streamed scan and pipes every SSE event into the store, which drives
 * LiveScanView. Both the Overview quick form and ScanModal start scans through this.
 */
export function useScan() {
  const startScanProgress = useAiseoStore((s) => s.startScanProgress);
  const setScanStage = useAiseoStore((s) => s.setScanStage);
  const setLiveAudit = useAiseoStore((s) => s.setLiveAudit);
  const addLiveProbe = useAiseoStore((s) => s.addLiveProbe);
  const setScanError = useAiseoStore((s) => s.setScanError);
  const finishScan = useAiseoStore((s) => s.finishScan);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);
  const setHistory = useAiseoStore((s) => s.setHistory);

  const runScan = useCallback(
    async (payload: ScanRequestPayload) => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;

      startScanProgress({
        url: payload.url,
        brandName: payload.brand_name,
        competitors: payload.competitors,
      });

      try {
        await streamScan(
          payload,
          {
            onStage: (stage) => {
              const step = KNOWN_STEPS.includes(stage.step as ScanStep)
                ? (stage.step as ScanStep)
                : "audit";
              setScanStage(step, stage);
            },
            onAuditComplete: (audit) => setLiveAudit(audit),
            onPromptProbed: (evt) => addLiveProbe(evt.index, evt.probe),
            onComplete: async ({ report, graph }) => {
              setReportAndGraph(report, graph);
              finishScan(report);
              try {
                setHistory(await fetchHistory());
              } catch {
                // Non-fatal: history list just won't include this scan until next load.
              }
            },
          },
          controller.signal,
        );
      } catch (err) {
        if (controller.signal.aborted) return;
        setScanError(err instanceof Error ? err.message : "Scan failed");
      } finally {
        if (activeController === controller) activeController = null;
      }
    },
    [
      addLiveProbe,
      finishScan,
      setHistory,
      setLiveAudit,
      setReportAndGraph,
      setScanError,
      setScanStage,
      startScanProgress,
    ],
  );

  const cancelScan = useCallback(() => {
    activeController?.abort();
    activeController = null;
    useAiseoStore.setState({ isScanning: false });
    useAiseoStore.getState().closeLiveScan();
  }, []);

  return { runScan, cancelScan };
}
