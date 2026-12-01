import type {
  ActionCategory,
  ActionPlan,
  BrandTrendPoint,
  EngineName,
  GraphPayload,
  HealthStatus,
  OutreachStatus,
  OutreachTarget,
  PromptProbeResult,
  ScanReport,
  ScanRequestPayload,
  ScanSummary,
  TechnicalAuditResult,
  VerifyResponse,
} from "@/types/aiseo";

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error("Failed to check backend health");
  return res.json();
}

/** Id of the built-in example report: only opened on purpose (e.g. "View an example report"). */
export const EXAMPLE_SCAN_ID = "kova-sandbox";

export async function fetchSandbox(): Promise<{ report: ScanReport; graph: GraphPayload }> {
  const res = await fetch("/api/demo/sandbox");
  if (!res.ok) throw new Error("Failed to load the example report");
  return res.json();
}

export async function fetchHistory(): Promise<ScanSummary[]> {
  const res = await fetch("/api/scans");
  if (!res.ok) throw new Error("Failed to load scan history");
  return res.json();
}

export async function fetchScanWithGraph(
  scanId: string,
): Promise<{ report: ScanReport; graph: GraphPayload }> {
  const [reportRes, graphRes] = await Promise.all([
    fetch(`/api/scans/${encodeURIComponent(scanId)}`),
    fetch(`/api/scans/${encodeURIComponent(scanId)}/graph`),
  ]);
  if (!reportRes.ok || !graphRes.ok) {
    throw new Error("Failed to load saved scan report");
  }
  const [report, graph] = await Promise.all([reportRes.json(), graphRes.json()]);
  return { report, graph };
}

export async function fetchBrandTrends(brandName: string): Promise<BrandTrendPoint[]> {
  const res = await fetch(`/api/brands/${encodeURIComponent(brandName)}/trends`);
  if (!res.ok) throw new Error("Failed to load brand trends");
  return res.json();
}

export async function fetchOutreach(brandName?: string): Promise<OutreachTarget[]> {
  const query = brandName ? `?brand_name=${encodeURIComponent(brandName)}` : "";
  const res = await fetch(`/api/outreach${query}`);
  if (!res.ok) throw new Error("Failed to load outreach targets");
  return res.json();
}

export async function createOutreach(payload: {
  brand_name: string;
  url: string;
  title?: string;
  status?: OutreachStatus;
  notes?: string;
}): Promise<OutreachTarget> {
  const res = await fetch("/api/outreach", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to create outreach target");
  return res.json();
}

export async function updateOutreach(
  targetId: string,
  payload: { status?: OutreachStatus; notes?: string },
): Promise<OutreachTarget> {
  const res = await fetch(`/api/outreach/${encodeURIComponent(targetId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to update outreach target");
  return res.json();
}

async function errorDetail(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    return typeof body?.detail === "string" ? body.detail : fallback;
  } catch {
    return fallback;
  }
}

export async function fetchActionPlan(scanId: string): Promise<ActionPlan> {
  const res = await fetch(`/api/scans/${encodeURIComponent(scanId)}/actions`);
  if (!res.ok) throw new Error(await errorDetail(res, "Failed to load action plan"));
  return res.json();
}

export async function setActionDone(
  scanId: string,
  category: ActionCategory,
  done: boolean,
): Promise<ActionPlan> {
  const res = await fetch(
    `/api/scans/${encodeURIComponent(scanId)}/actions/${encodeURIComponent(category)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done }),
    },
  );
  if (!res.ok) throw new Error(await errorDetail(res, "Failed to update action"));
  return res.json();
}

/** Re-run the free site checks against the live site (all plan items when categories is omitted). */
export async function verifyActions(
  scanId: string,
  categories?: ActionCategory[],
): Promise<VerifyResponse> {
  const res = await fetch(`/api/scans/${encodeURIComponent(scanId)}/actions/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ categories: categories ?? null }),
  });
  if (!res.ok) throw new Error(await errorDetail(res, "Verification failed"));
  return res.json();
}

export async function probeFollowupPrompt(
  scanId: string,
  payload: { prompt: string; engine?: "gemini" | "perplexity" | "openai" },
): Promise<{ report: ScanReport; graph: GraphPayload }> {
  const res = await fetch(`/api/scans/${encodeURIComponent(scanId)}/probe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: payload.prompt,
      engine: payload.engine ?? "gemini",
      allow_demo_fallback: true,
    }),
  });
  if (!res.ok) throw new Error("Failed to probe prompt");
  return res.json();
}

export interface PlannedProbe {
  index: number;
  engine: EngineName;
  prompt: string;
  /** True when this engine has no API key and the demo simulator will answer. */
  simulated?: boolean;
}

export interface ScanStageEvent {
  step: "audit" | "visibility" | "fixes" | string;
  message: string;
  total_prompts?: number;
  planned?: PlannedProbe[];
  /** Sent on the first stage: engines that will run, and which of them are simulated. */
  engines?: EngineName[];
  simulated_engines?: EngineName[];
}

export interface StreamHandlers {
  onStage?: (payload: ScanStageEvent) => void;
  onAuditComplete?: (audit: TechnicalAuditResult) => void;
  onPromptProbed?: (payload: {
    index: number;
    completed: number;
    total: number;
    probe: PromptProbeResult;
  }) => void;
  onComplete?: (payload: { report: ScanReport; graph: GraphPayload }) => void;
}

export async function streamScan(
  payload: ScanRequestPayload,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch("/api/scan/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => "Stream connection failed");
    throw new Error(errText || `HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processBlock = (block: string) => {
    const lines = block.split("\n");
    let eventName = "message";
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (!dataLines.length) return;
    const parsed = JSON.parse(dataLines.join("\n"));

    if (eventName === "stage") handlers.onStage?.(parsed);
    else if (eventName === "audit_complete") handlers.onAuditComplete?.(parsed.technical_audit);
    else if (eventName === "prompt_probed") handlers.onPromptProbed?.(parsed);
    else if (eventName === "scan_complete") handlers.onComplete?.(parsed);
    else if (eventName === "error") throw new Error(parsed.detail || "Scan stream error");
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      if (part.trim()) processBlock(part);
    }
  }

  if (buffer.trim()) {
    processBlock(buffer);
  }
}
