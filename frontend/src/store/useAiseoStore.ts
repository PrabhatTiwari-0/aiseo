import { create } from "zustand";

import type { PlannedProbe, ScanStageEvent } from "@/lib/api";

import type {
  EngineName,
  GraphPayload,
  HealthStatus,
  PromptProbeResult,
  ScanReport,
  ScanSummary,
  TechnicalAuditResult,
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
  reducedMotion: boolean;
  commandOpen: boolean;
  scanModalOpen: boolean;
  mobileSidebarOpen: boolean;

  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  selectedXRayLayer: number;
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
  setRenderDimension: (dim: RenderDimension) => void;
  setEngineFilter: (filter: EngineFilter) => void;
  triggerCameraPreset: (preset: CameraPreset) => void;
  setReducedMotion: (val: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  setScanModalOpen: (open: boolean) => void;
  setMobileSidebarOpen: (open: boolean) => void;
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
  reducedMotion: false,
  commandOpen: false,
  scanModalOpen: false,
  mobileSidebarOpen: false,

  selectedNodeId: null,
  hoveredNodeId: null,
  selectedXRayLayer: 0,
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
  setReportAndGraph: (report, graph) =>
    set({
      report,
      graph,
      engineFilter: "all",
      selectedNodeId: graph.nodes[0]?.id ?? null,
      hoveredNodeId: null,
    }),
  setHistory: (history) => set({ history }),
  setActiveWorkspace: (activeWorkspace) => set({ activeWorkspace }),
  setRenderDimension: (renderDimension) => set({ renderDimension }),
  setEngineFilter: (engineFilter) => set({ engineFilter }),
  triggerCameraPreset: (cameraPreset) =>
    set((s) => ({
      cameraPreset,
      cameraPresetTick: s.cameraPresetTick + 1,
      ...(cameraPreset === "reset" ? { selectedNodeId: s.graph?.nodes[0]?.id ?? null } : {}),
    })),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setScanModalOpen: (scanModalOpen) => set({ scanModalOpen }),
  setMobileSidebarOpen: (mobileSidebarOpen) => set({ mobileSidebarOpen }),
  setSelectedNodeId: (selectedNodeId) => set({ selectedNodeId }),
  setHoveredNodeId: (hoveredNodeId) => set({ hoveredNodeId }),
  setSelectedXRayLayer: (selectedXRayLayer) => set({ selectedXRayLayer }),
  setOrbitTourStep: (orbitTourStep) => set({ orbitTourStep }),

  startScanProgress: (scanTarget) =>
    set({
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
    }),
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
