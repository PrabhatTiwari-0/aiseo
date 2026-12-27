import type {
  ActionCategory,
  ActionPlan,
  AuthResponse,
  BillingPlan,
  BrandTrendPoint,
  EngineName,
  GraphPayload,
  HealthStatus,
  OutreachStatus,
  OutreachTarget,
  PlanTier,
  PromptProbeResult,
  QuickAuditResponse,
  ScanReport,
  ScanRequestPayload,
  ScanSummary,
  TechnicalAuditResult,
  UserProfile,
  VerifyResponse,
} from "@/types/aiseo";

export const AUTH_TOKEN_KEY = "aiseo_auth_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(AUTH_TOKEN_KEY);
}

export function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredToken();
  return {
    ...(extra ?? {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export class PaymentRequiredError extends Error {
  requiredPlan: PlanTier;

  constructor(message: string, requiredPlan: PlanTier) {
    super(message);
    this.name = "PaymentRequiredError";
    this.requiredPlan = requiredPlan;
  }
}

/** Why the site itself could not be loaded (from the backend's `reason` code). */
export type QuickAuditFetchReason =
  | "blocked"
  | "not_found"
  | "server_error"
  | "dns"
  | "timeout"
  | "redirects"
  | "tls"
  | "unreachable";

export class QuickAuditFetchError extends Error {
  reason: QuickAuditFetchReason | string;
  status: number | null;

  constructor(reason: string, status: number | null) {
    super(reason);
    this.name = "QuickAuditFetchError";
    this.reason = reason;
    this.status = status;
  }
}

export class QuickAuditRateLimitError extends Error {
  retryAfter: number;

  constructor(message: string, retryAfter: number) {
    super(message);
    this.name = "QuickAuditRateLimitError";
    this.retryAfter = retryAfter;
  }
}

export async function quickAudit(url: string): Promise<QuickAuditResponse> {
  const res = await fetch("/api/audit/quick", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (res.status === 429) {
    const err = await res.json().catch(() => null);
    const detail = err?.detail;
    const msg =
      (typeof detail === "object" ? detail?.message : detail) ||
      "You've used today's free checks. Sign up to keep going.";
    const retryAfter = typeof detail === "object" ? Number(detail?.retry_after ?? 60) : 60;
    throw new QuickAuditRateLimitError(msg, retryAfter);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    const detail = err?.detail;
    if (detail && typeof detail === "object" && typeof detail.reason === "string") {
      throw new QuickAuditFetchError(detail.reason, typeof detail.status === "number" ? detail.status : null);
    }
    if (res.status === 400) {
      throw new Error(detail === "not_a_url" ? "not_a_url" : "not_public");
    }
    throw new Error("service_unavailable");
  }
  return res.json();
}

export async function registerUser(payload: {
  email: string;
  password: string;
  name?: string;
}): Promise<AuthResponse> {
  const res = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Registration failed" }));
    throw new Error(err.detail || "Registration failed");
  }
  return res.json();
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Invalid credentials" }));
    throw new Error(err.detail || "Invalid credentials");
  }
  return res.json();
}

export async function fetchMe(token?: string): Promise<UserProfile> {
  const headers = token ? { Authorization: `Bearer ${token}` } : authHeaders();
  const res = await fetch("/api/auth/me", { headers });
  if (!res.ok) throw new Error("Not authenticated");
  return res.json();
}

export async function forgotPassword(
  email: string,
): Promise<{ ok: boolean; message: string; reset_token?: string | null }> {
  const res = await fetch("/api/auth/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(err.detail || "Could not start password reset");
  }
  return res.json();
}

export async function resetPassword(
  token: string,
  new_password: string,
): Promise<{ ok: boolean; message: string }> {
  const res = await fetch("/api/auth/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, new_password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Reset failed" }));
    throw new Error(err.detail || "Invalid or expired reset token");
  }
  return res.json();
}

export async function changePassword(payload: {
  current_password: string;
  new_password: string;
}): Promise<AuthResponse> {
  const res = await fetch("/api/auth/change-password", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Could not change password" }));
    throw new Error(err.detail || "Could not change password");
  }
  return res.json();
}

export async function fetchBillingPlans(): Promise<BillingPlan[]> {
  const res = await fetch("/api/billing/plans");
  if (!res.ok) throw new Error("Failed to load billing plans");
  const data = await res.json();
  return data.plans ?? [];
}

export async function startStripeCheckout(
  plan_tier: PlanTier,
  annual = false,
): Promise<string | null> {
  const res = await fetch("/api/billing/checkout", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ plan_tier, annual }),
  });
  if (res.status === 501) return null;
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Checkout failed" }));
    throw new Error(err.detail || "Checkout failed");
  }
  const data = await res.json();
  return data.checkout_url ?? null;
}

export async function upgradePlan(plan_tier: PlanTier, annual = false): Promise<UserProfile> {
  const res = await fetch("/api/billing/upgrade", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ plan_tier, annual }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Upgrade failed" }));
    throw new Error(err.detail || "Upgrade failed");
  }
  return res.json();
}

export async function setWeeklyEmail(id: string, enabled: boolean): Promise<void> {
  const res = await fetch(`/api/schedules/${encodeURIComponent(id)}/digest?enabled=${enabled}`, {
    method: "PUT", headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Could not update weekly emails. Please try again.");
}

export interface ScanSchedule {
  monitor_crawl?: string;
  last_result?: string;
  last_check?: string;
  digest?: string;
  id: string;
  user_id: string;
  url: string;
  brand_name: string;
  cadence: "daily" | "weekly";
  next_run_at: string;
  created_at: string;
}

export async function fetchSchedules(): Promise<ScanSchedule[]> {
  const res = await fetch("/api/schedules", { headers: authHeaders() });
  if (!res.ok) return [];
  return res.json();
}

export async function createSchedule(payload: {
  monitor_crawl?: boolean;
  url: string;
  brand_name: string;
  cadence: "daily" | "weekly";
}): Promise<ScanSchedule> {
  const res = await fetch("/api/schedules", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data=await res.json().catch(()=>null);
    throw new Error(typeof data?.detail==="string"?data.detail:"Failed to save schedule");
  }
  return res.json();
}

export async function deleteSchedule(scheduleId: string): Promise<void> {
  const res = await fetch(`/api/schedules/${encodeURIComponent(scheduleId)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to remove schedule");
}

export async function suggestPrompts(payload: {
  url: string;
  brand_name: string;
  industry?: string;
  competitors?: string[];
}): Promise<string[]> {
  const res = await fetch("/api/prompts/suggest", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Could not suggest prompts from that URL");
  const data = await res.json();
  return data.prompts ?? [];
}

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
  const res = await fetch("/api/scans", { headers: authHeaders() });
  if (!res.ok) throw new Error("Failed to load scan history");
  return res.json();
}

export async function fetchScanWithGraph(
  scanId: string,
): Promise<{ report: ScanReport; graph: GraphPayload }> {
  const [reportRes, graphRes] = await Promise.all([
    fetch(`/api/scans/${encodeURIComponent(scanId)}`, { headers: authHeaders() }),
    fetch(`/api/scans/${encodeURIComponent(scanId)}/graph`, { headers: authHeaders() }),
  ]);
  if (!reportRes.ok || !graphRes.ok) {
    throw new Error("Failed to load saved scan report");
  }
  const [report, graph] = await Promise.all([reportRes.json(), graphRes.json()]);
  return { report, graph };
}

export async function fetchBrandTrends(brandName: string, scanId?: string): Promise<BrandTrendPoint[]> {
  // The example report has its own labelled history, never a real brand's scans.
  const url =
    scanId === EXAMPLE_SCAN_ID
      ? "/api/demo/sandbox/trends"
      : `/api/brands/${encodeURIComponent(brandName)}/trends`;
  const res = await fetch(url, { headers: authHeaders() });
  if (!res.ok) throw new Error("Failed to load brand trends");
  return res.json();
}

export async function fetchOutreach(brandName?: string, scanId?: string): Promise<OutreachTarget[]> {
  const query = brandName ? `?brand_name=${encodeURIComponent(brandName)}` : "";
  // The example report shows read-only sample rows instead of anyone's saved targets.
  const url = scanId === EXAMPLE_SCAN_ID ? "/api/demo/sandbox/outreach" : `/api/outreach${query}`;
  const res = await fetch(url, { headers: authHeaders() });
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
    headers: authHeaders({ "Content-Type": "application/json" }),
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
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to update outreach target");
  return res.json();
}

export async function deleteOutreach(targetId: string): Promise<void> {
  const res = await fetch(`/api/outreach/${encodeURIComponent(targetId)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to delete outreach target");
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
  const res = await fetch(`/api/scans/${encodeURIComponent(scanId)}/actions`, {
    headers: authHeaders(),
  });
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
      headers: authHeaders({ "Content-Type": "application/json" }),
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
    headers: authHeaders({ "Content-Type": "application/json" }),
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
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      prompt: payload.prompt,
      engine: payload.engine ?? "gemini",
      allow_demo_fallback: true,
    }),
  });
  if (!res.ok) throw new Error("Failed to probe prompt");
  return res.json();
}

export async function downloadScanReport(scanId: string, format: "pdf" | "md"): Promise<void> {
  const res = await fetch(`/api/scans/${encodeURIComponent(scanId)}/report.${format}`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    throw new Error(await errorDetail(res, `Failed to export ${format.toUpperCase()} report`));
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `aiseo-${scanId}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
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
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
    signal,
  });

  if (res.status === 402) {
    const err = await res.json().catch(() => null);
    const detail = err?.detail;
    const msg =
      (typeof detail === "object" ? detail?.message : detail) ||
      "Upgrade your plan to run this scan.";
    const reqPlan: PlanTier =
      (typeof detail === "object" ? detail?.required_plan : err?.required_plan) || "growth";
    throw new PaymentRequiredError(msg, reqPlan);
  }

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
