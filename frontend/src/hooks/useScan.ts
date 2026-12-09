"use client";

import { useCallback } from "react";

import { fetchHistory, fetchMe, getStoredToken, PaymentRequiredError, streamScan } from "@/lib/api";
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
  const setUpgradeModal = useAiseoStore((s) => s.setUpgradeModal);
  const closeLiveScan = useAiseoStore((s) => s.closeLiveScan);
  const setAuthSession = useAiseoStore((s) => s.setAuthSession);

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
                const tok = getStoredToken();
                if (tok) setAuthSession(tok, await fetchMe(tok));
              } catch {
                // Non-fatal: history/profile refresh can fail silently.
              }
            },
          },
          controller.signal,
        );
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof PaymentRequiredError) {
          closeLiveScan();
          setUpgradeModal({
            open: true,
            requiredPlan: err.requiredPlan,
            reason: err.message,
          });
          return;
        }
        setScanError(err instanceof Error ? err.message : "Scan failed");
      } finally {
        if (activeController === controller) activeController = null;
      }
    },
    [
      addLiveProbe,
      closeLiveScan,
      finishScan,
      setAuthSession,
      setHistory,
      setLiveAudit,
      setReportAndGraph,
      setScanError,
      setScanStage,
      setUpgradeModal,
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
