import { create } from "zustand";

import { worstLayerIndex } from "@/lib/layers";
import { AUTH_TOKEN_KEY, EXAMPLE_SCAN_ID, type PlannedProbe, type ScanStageEvent } from "@/lib/api";

import type {
  ActionCategory,
  EngineName,
  GraphPayload,
  HealthStatus,
  PlanTier,
  PromptProbeResult,
  ScanReport,
  ScanSummary,
  TechnicalAuditResult,
  UserProfile,
} from "@/types/aiseo";

export type ActiveWorkspace =
  | "overview"
  | "constellation"
  | "xray"
  | "outreach"
  | "trends"
  | "fixes";
export type RenderDimension = "3d" | "2d";
export type EngineFilter = "all" | "gemini" | "perplexity" | "openai";
export type CameraPreset = "iso" | "top" | "reset";
export type ThemeMode = "light" | "dark";
export type ScanStep = "audit" | "visibility" | "fixes" | "done";

export interface ScanTarget {
  url: string;
  brandName: string;
  competitors: string[];
}

const SCAN_PREFILL_KEY = "aiseo.scanPrefill";

function readStoredPrefill(): { url: string; brand: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SCAN_PREFILL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { url?: string; brand?: string };
    return typeof parsed?.url === "string"
      ? { url: parsed.url, brand: typeof parsed.brand === "string" ? parsed.brand : "" }
      : null;
  } catch {
    return null;
  }
}

export function hydrateScanPrefillFromSession(): { url: string; brand: string } | null {
  return readStoredPrefill();
}

interface AiseoState {
  health: HealthStatus | null;
  report: ScanReport | null;
  graph: GraphPayload | null;
  history: ScanSummary[];

  theme: ThemeMode;
  activeWorkspace: ActiveWorkspace;
  renderDimension: RenderDimension;
  engineFilter: EngineFilter;
  cameraPreset: CameraPreset;
  cameraPresetTick: number;
  pullBackRevealTick: number;
  reducedMotion: boolean;
  commandOpen: boolean;
  scanModalOpen: boolean;
  scanModalShowKeys: boolean;
  scanPrefill: { url: string; brand: string } | null;
  mobileSidebarOpen: boolean;
  user: UserProfile | null;
  authModalOpen: boolean;
  upgradeModal: { open: boolean; requiredPlan?: PlanTier; reason?: string };

  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  selectedXRayLayer: number;
  requestedFixItem: ActionCategory | null;
  /** Current step of the Answer Orbit guided tour (null = not touring). */
  orbitTourStep: number | null;

  /** Live scan theatre state (see components/hud/LiveScanView). */
  liveScanOpen: boolean;
  isScanning: boolean;
  scanTarget: ScanTarget | null;
  scanStep: ScanStep | null;
  scanStatusText: string;
  scanStartedAt: number | null;
  liveAudit: TechnicalAuditResult | null;
  plannedProbes: PlannedProbe[];
  /** Engines running this scan and which are simulated; null until the server says. */
  scanEngines: EngineName[] | null;
  simulatedEngines: EngineName[] | null;
  /** Completed probes keyed by their stream `index`. */
  liveProbes: Record<number, PromptProbeResult>;
  scanTotalPrompts: number;
  scanError: string | null;
  /** Final report from the scan just completed (null while running). */
  scanResult: ScanReport | null;

  setTheme: (theme: ThemeMode) => void;
  setHealth: (health: HealthStatus) => void;
  setReportAndGraph: (report: ScanReport, graph: GraphPayload) => void;
  setHistory: (history: ScanSummary[]) => void;
  setActiveWorkspace: (ws: ActiveWorkspace) => void;
  openFixItem: (cat: ActionCategory | null) => void;
  setRenderDimension: (dim: RenderDimension) => void;
  setEngineFilter: (filter: EngineFilter) => void;
  triggerCameraPreset: (preset: CameraPreset) => void;
  triggerPullBackReveal: () => void;
  setReducedMotion: (val: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  setScanModalOpen: (open: boolean, showKeys?: boolean) => void;
  setScanPrefill: (prefill: { url: string; brand: string } | null) => void;
  setMobileSidebarOpen: (open: boolean) => void;
  setAuthSession: (token: string | null, user: UserProfile | null) => void;
  setAuthModalOpen: (open: boolean) => void;
  setUpgradeModal: (modal: { open: boolean; requiredPlan?: PlanTier; reason?: string }) => void;
  setSelectedNodeId: (id: string | null) => void;
  setHoveredNodeId: (id: string | null) => void;
  setSelectedXRayLayer: (layerIdx: number) => void;
  setOrbitTourStep: (step: number | null) => void;

  startScanProgress: (target: ScanTarget) => void;
  setScanStage: (step: ScanStep, event: ScanStageEvent) => void;
  setLiveAudit: (audit: TechnicalAuditResult) => void;
  addLiveProbe: (index: number, probe: PromptProbeResult) => void;
  setScanError: (err: string | null) => void;
  finishScan: (report: ScanReport) => void;
  closeLiveScan: () => void;
}

export const useAiseoStore = create<AiseoState>((set) => ({
  health: null,
  report: null,
  graph: null,
  history: [],

  theme: "light",
  activeWorkspace: "overview",
  renderDimension: "2d",
  engineFilter: "all",
  cameraPreset: "iso",
  cameraPresetTick: 0,
  pullBackRevealTick: 0,
  reducedMotion: false,
  commandOpen: false,
  scanModalOpen: false,
  scanModalShowKeys: false,
  scanPrefill: null,
  mobileSidebarOpen: false,
  user: null,
  authModalOpen: false,
  upgradeModal: { open: false },

  selectedNodeId: null,
  hoveredNodeId: null,
  selectedXRayLayer: 0,
  requestedFixItem: null,
  orbitTourStep: null,

  liveScanOpen: false,
  isScanning: false,
  scanTarget: null,
  scanStep: null,
  scanStatusText: "",
  scanStartedAt: null,
  liveAudit: null,
  plannedProbes: [],
  scanEngines: null,
  simulatedEngines: null,
  liveProbes: {},
  scanTotalPrompts: 0,
  scanError: null,
  scanResult: null,

  setTheme: (theme) => set({ theme }),
  setHealth: (health) => set({ health }),
  setReportAndGraph: (report, graph) => {
    if (typeof window !== "undefined" && report.id !== EXAMPLE_SCAN_ID && report.brand_name) {
      try {
        window.localStorage.setItem("aiseo.lastBrand", report.brand_name);
      } catch {
        // Ignore storage restrictions.
      }
    }
    return set({
      report,
      graph,
      engineFilter: "all",
      selectedNodeId: graph.nodes[0]?.id ?? null,
      hoveredNodeId: null,
      selectedXRayLayer: worstLayerIndex(report.technical_audit),
    });
  },
  setHistory: (history) => set({ history }),
  setActiveWorkspace: (activeWorkspace) =>
    set((s) => ({
      activeWorkspace,
      requestedFixItem: activeWorkspace === "fixes" ? s.requestedFixItem : null,
    })),
  openFixItem: (requestedFixItem) => set({ activeWorkspace: "fixes", requestedFixItem }),
  setRenderDimension: (renderDimension) => set({ renderDimension }),
  setEngineFilter: (engineFilter) => set({ engineFilter }),
  triggerCameraPreset: (cameraPreset) =>
    set((s) => ({
      cameraPreset,
      cameraPresetTick: s.cameraPresetTick + 1,
      ...(cameraPreset === "reset" ? { selectedNodeId: s.graph?.nodes[0]?.id ?? null } : {}),
    })),
  triggerPullBackReveal: () =>
    set((s) => ({ pullBackRevealTick: s.pullBackRevealTick + 1 })),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setScanModalOpen: (scanModalOpen, showKeys = false) =>
    set({ scanModalOpen, scanModalShowKeys: scanModalOpen ? showKeys : false }),
  setScanPrefill: (scanPrefill) => {
    if (typeof window !== "undefined") {
      try {
        if (scanPrefill) {
          window.sessionStorage.setItem(SCAN_PREFILL_KEY, JSON.stringify(scanPrefill));
        } else {
          window.sessionStorage.removeItem(SCAN_PREFILL_KEY);
        }
      } catch {
        // Ignore storage errors in private browsing or restricted frames.
      }
    }
    return set({ scanPrefill });
  },
  setMobileSidebarOpen: (mobileSidebarOpen) => set({ mobileSidebarOpen }),
  setAuthSession: (token, user) => {
    if (typeof window !== "undefined") {
      if (token) window.localStorage.setItem(AUTH_TOKEN_KEY, token);
      else window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
    set({ user });
  },
  setAuthModalOpen: (authModalOpen) => set({ authModalOpen }),
  setUpgradeModal: (upgradeModal) => set({ upgradeModal }),
  setSelectedNodeId: (selectedNodeId) => set({ selectedNodeId }),
  setHoveredNodeId: (hoveredNodeId) => set({ hoveredNodeId }),
  setSelectedXRayLayer: (selectedXRayLayer) => set({ selectedXRayLayer }),
  setOrbitTourStep: (orbitTourStep) => set({ orbitTourStep }),

  startScanProgress: (scanTarget) => {
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(SCAN_PREFILL_KEY);
      } catch {
        // Ignore storage errors.
      }
    }
    return set({
      scanPrefill: null,
      liveScanOpen: true,
      isScanning: true,
      scanTarget,
      scanStep: "audit",
      scanStatusText: "Connecting to scan pipeline...",
      scanStartedAt: Date.now(),
      liveAudit: null,
      plannedProbes: [],
      scanEngines: null,
      simulatedEngines: null,
      liveProbes: {},
      scanTotalPrompts: 0,
      scanError: null,
      scanResult: null,
    });
  },
  setScanStage: (scanStep, event) =>
    set((state) => ({
      scanStep,
      scanStatusText: event.message,
      scanTotalPrompts: event.total_prompts ?? state.scanTotalPrompts,
      plannedProbes: event.planned ?? state.plannedProbes,
      scanEngines: event.engines ?? state.scanEngines,
      simulatedEngines: event.simulated_engines ?? state.simulatedEngines,
    })),
  setLiveAudit: (liveAudit) => set({ liveAudit }),
  addLiveProbe: (index, probe) =>
    set((state) => ({ liveProbes: { ...state.liveProbes, [index]: probe } })),
  setScanError: (scanError) => set({ scanError, isScanning: false }),
  finishScan: (scanResult) =>
    set({ isScanning: false, scanStep: "done", scanStatusText: "", scanResult }),
  closeLiveScan: () =>
    set({ liveScanOpen: false, scanError: null, activeWorkspace: "overview" }),
}));
