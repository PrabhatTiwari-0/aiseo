import { create } from "zustand";

import type {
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

  isScanning: boolean;
  scanStatusText: string;
  liveAudit: TechnicalAuditResult | null;
  liveProbes: PromptProbeResult[];
  scanTotalPrompts: number;
  scanError: string | null;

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

  startScanProgress: () => void;
  setScanStage: (text: string, totalPrompts?: number) => void;
  setLiveAudit: (audit: TechnicalAuditResult) => void;
  appendLiveProbe: (probe: PromptProbeResult) => void;
  setScanError: (err: string | null) => void;
  finishScan: () => void;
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

  isScanning: false,
  scanStatusText: "",
  liveAudit: null,
  liveProbes: [],
  scanTotalPrompts: 0,
  scanError: null,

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

  startScanProgress: () =>
    set({
      isScanning: true,
      scanStatusText: "Initializing scan pipeline...",
      liveAudit: null,
      liveProbes: [],
      scanTotalPrompts: 0,
      scanError: null,
    }),
  setScanStage: (scanStatusText, totalPrompts) =>
    set((state) => ({
      scanStatusText,
      scanTotalPrompts: totalPrompts ?? state.scanTotalPrompts,
    })),
  setLiveAudit: (liveAudit) => set({ liveAudit }),
  appendLiveProbe: (probe) =>
    set((state) => ({ liveProbes: [...state.liveProbes, probe] })),
  setScanError: (scanError) => set({ scanError, isScanning: false }),
  finishScan: () => set({ isScanning: false, scanStatusText: "" }),
}));
