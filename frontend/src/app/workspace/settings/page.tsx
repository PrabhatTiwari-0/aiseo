"use client";

import { ArrowLeft, CalendarClock, KeyRound, Loader2, Lock, LogOut, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { EngineLogo, StatusPill } from "@/components/hud/ui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  changePassword,
  deleteSchedule,
  setWeeklyEmail,
  fetchBillingPlans,
  fetchHealth,
  fetchMe,
  fetchSchedules,
  getStoredToken,
  startStripeCheckout,
  type ScanSchedule,
} from "@/lib/api";
import { getEngineDisplayState } from "@/lib/layers";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { BillingPlan, EngineName, PlanTier } from "@/types/aiseo";

const BYOK_SESSION_KEYS = {
  gemini: "aiseo.byok.gemini",
  perplexity: "aiseo.byok.perplexity",
  openai: "aiseo.byok.openai",
} as const;

function tierLabel(tier: string): string {
  return tier.charAt(0).toUpperCase() + tier.slice(1);
}

function formatResetDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

/** "3 of 5" with a bar; turns amber near the limit and red at it. */
function UsageMeter({ label, used, limit, note }: { label: string; used: number; limit: number; note?: string }) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const tone = pct >= 100 ? "bg-error" : pct >= 80 ? "bg-warning" : "bg-accent-solid";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-caption text-muted">{label}</span>
        <span className="text-body-sm tabular-nums text-ink">
          <span className="font-semibold">{used.toLocaleString()}</span>
          <span className="text-ink-2"> of {limit.toLocaleString()}</span>
        </span>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={used}
      >
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      {note && <div className="mt-1.5 text-caption text-ink-2">{note}</div>}
    </div>
  );
}

export default function WorkspaceSettingsPage() {
  const user = useAiseoStore((s) => s.user);
  const health = useAiseoStore((s) => s.health);
  const setHealth = useAiseoStore((s) => s.setHealth);
  const setAuthSession = useAiseoStore((s) => s.setAuthSession);

  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [schedules, setSchedules] = useState<ScanSchedule[]>([]);
  const [loadingSchedules, setLoadingSchedules] = useState(true);

  const [geminiKey, setGeminiKey] = useState("");
  const [perplexityKey, setPerplexityKey] = useState("");
  const [openaiKey, setOpenaiKey] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState<PlanTier | null>(null);
  const [savingDigest, setSavingDigest] = useState(false);
  const [digestError, setDigestError] = useState("");
  const [billingNotice, setBillingNotice] = useState<string | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState(false);

  useEffect(() => {
    fetchHealth().then(setHealth).catch(() => {});
    fetchBillingPlans().then(setPlans).catch(() => {});

    const tok = getStoredToken();
    if (tok && !user) {
      fetchMe(tok)
        .then((u) => setAuthSession(tok, u))
        .catch(() => setAuthSession(null, null));
    }

    fetchSchedules()
      .then(setSchedules)
      .catch(() => setSchedules([]))
      .finally(() => setLoadingSchedules(false));

    try {
      setGeminiKey(window.sessionStorage.getItem(BYOK_SESSION_KEYS.gemini) ?? "");
      setPerplexityKey(window.sessionStorage.getItem(BYOK_SESSION_KEYS.perplexity) ?? "");
      setOpenaiKey(window.sessionStorage.getItem(BYOK_SESSION_KEYS.openai) ?? "");
    } catch {
      // Ignore storage access errors.
    }
  }, [setAuthSession, setHealth, user]);

  const saveSessionKeys = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (geminiKey.trim()) window.sessionStorage.setItem(BYOK_SESSION_KEYS.gemini, geminiKey.trim());
      else window.sessionStorage.removeItem(BYOK_SESSION_KEYS.gemini);

      if (perplexityKey.trim()) window.sessionStorage.setItem(BYOK_SESSION_KEYS.perplexity, perplexityKey.trim());
      else window.sessionStorage.removeItem(BYOK_SESSION_KEYS.perplexity);

      if (openaiKey.trim()) window.sessionStorage.setItem(BYOK_SESSION_KEYS.openai, openaiKey.trim());
      else window.sessionStorage.removeItem(BYOK_SESSION_KEYS.openai);
    } catch {
      // Ignore storage restrictions.
    }
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const clearSessionKeys = () => {
    setGeminiKey("");
    setPerplexityKey("");
    setOpenaiKey("");
    try {
      window.sessionStorage.removeItem(BYOK_SESSION_KEYS.gemini);
      window.sessionStorage.removeItem(BYOK_SESSION_KEYS.perplexity);
      window.sessionStorage.removeItem(BYOK_SESSION_KEYS.openai);
    } catch {
      // Ignore.
    }
  };

  const handleUpgrade = async (tier: PlanTier) => {
    setBillingNotice(null);
    setCheckoutLoading(tier);
    try {
      const checkoutUrl = await startStripeCheckout(tier);
      if (checkoutUrl) {
        window.location.href = checkoutUrl;
        return;
      }
      setBillingNotice("Online billing is currently unavailable.");
    } catch (err) {
      setBillingNotice(err instanceof Error ? err.message : "Could not start checkout.");
    } finally {
      setCheckoutLoading(null);
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    try {
      await deleteSchedule(id);
      setSchedules((prev) => prev.filter((s) => s.id !== id));
    } catch {
      // Ignore failures silently; schedule list remains unchanged.
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || newPassword.length < 8 || pwBusy) return;
    setPwBusy(true);
    setPwError(null);
    setPwSuccess(false);
    try {
      const res = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setAuthSession(res.access_token, res.user);
      setCurrentPassword("");
      setNewPassword("");
      setPwOpen(false);
      setPwSuccess(true);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setPwBusy(false);
    }
  };

  const activeTier: PlanTier = user?.plan_tier ?? "free";
  const canByok = activeTier === "growth" || activeTier === "agency";
  const currentPlan = plans.find((p) => p.tier === activeTier);

  const engines: Array<{ id: EngineName; label: string; serverConfigured: boolean; sessionKey: string }> = [
    { id: "gemini", label: "Gemini", serverConfigured: Boolean(health?.gemini_configured), sessionKey: geminiKey },
    { id: "perplexity", label: "Perplexity", serverConfigured: Boolean(health?.perplexity_configured), sessionKey: perplexityKey },
    { id: "openai", label: "ChatGPT", serverConfigured: Boolean(health?.openai_configured), sessionKey: openaiKey },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-1.5 text-body-sm font-medium text-ink-2 hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            <span>Back to workspace</span>
          </Link>
          <span className="text-caption font-medium text-muted">Settings</span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-8 p-4 py-8 sm:p-6 sm:py-10">
        <div>
          <h1 className="text-title text-ink">Workspace settings</h1>
          <p className="mt-1 text-body-sm text-ink-2">
            Manage AI engine connections, subscription limits, recurring schedules, and your account.
          </p>
        </div>

        {/* 1. Engines & BYOK keys */}
        <section id="engines" className="space-y-4 rounded-card border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-title-sm text-ink">
                <KeyRound className="h-4 w-4 text-accent-ink" aria-hidden />
                <span>AI engines and API keys</span>
              </h2>
              <p className="mt-1 text-body-sm text-ink-2">
                Connected keys run live grounded retrieval. Optional personal keys entered here stay in this browser session only and are forwarded when you launch a scan.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {engines.map((eng) => {
              const info = getEngineDisplayState({
                engine: eng.id,
                planTier: activeTier,
                serverConfigured: eng.serverConfigured,
                hasSessionKey: canByok && Boolean(eng.sessionKey.trim()),
              });
              const tone =
                info.state === "connected" || info.state === "session"
                  ? "success"
                  : info.state === "simulated"
                    ? "simulated"
                    : "neutral";
              return (
                <div
                  key={eng.id}
                  className="flex items-center justify-between rounded-btn border border-line bg-canvas px-3.5 py-2.5"
                >
                  <span className="inline-flex items-center gap-2 text-body-sm font-medium text-ink">
                    <EngineLogo engine={eng.id} size={16} />
                    {eng.label}
                  </span>
                  <StatusPill tone={tone}>{info.label}</StatusPill>
                </div>
              );
            })}
          </div>

          {!canByok ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-btn border border-dashed border-line bg-canvas px-4 py-3 text-body-sm">
              <div className="flex items-center gap-2 text-ink-2">
                <Lock className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                <span>
                  Using your own API keys is available on <strong className="font-medium text-ink">Growth</strong> and{" "}
                  <strong className="font-medium text-ink">Agency</strong> plans.
                </span>
              </div>
              <Link href="/pricing" className="text-body-sm font-medium text-accent-ink hover:underline">
                View Growth plan →
              </Link>
            </div>
          ) : (
            <form onSubmit={saveSessionKeys} className="space-y-3 border-t border-line pt-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-caption font-medium text-ink-2">Gemini API Key</label>
                <Input
                  type="password"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="AIza…"
                />
              </div>
              <div>
                <label className="mb-1 block text-caption font-medium text-ink-2">Perplexity API Key</label>
                <Input
                  type="password"
                  value={perplexityKey}
                  onChange={(e) => setPerplexityKey(e.target.value)}
                  placeholder="pplx-..."
                />
              </div>
              <div>
                <label className="mb-1 block text-caption font-medium text-ink-2">OpenAI API Key</label>
                <Input
                  type="password"
                  value={openaiKey}
                  onChange={(e) => setOpenaiKey(e.target.value)}
                  placeholder="sk-..."
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button type="submit" size="sm" variant="primary">
                Save keys for session
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={clearSessionKeys}>
                Clear keys
              </Button>
              {savedNotice && <span className="text-caption text-success-ink">Saved for this browser session.</span>}
            </div>
          </form>
          )}
        </section>

        {/* 2. Plan & Usage */}
        <section id="billing" className="space-y-4 rounded-card border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-title-sm text-ink">
                <Sparkles className="h-4 w-4 text-accent-ink" aria-hidden />
                <span>Plan and usage</span>
              </h2>
              <p className="mt-1 text-body-sm text-ink-2">
                {user
                  ? `You're on the ${tierLabel(activeTier)} plan.${
                      user.usage_resets_at ? ` Monthly counts reset on ${formatResetDate(user.usage_resets_at)}.` : ""
                    }`
                  : "Sign in to see your plan and usage."}
              </p>
            </div>
            <Link href="/pricing" className="text-body-sm font-medium text-accent-ink hover:underline">
              Compare all plans →
            </Link>
          </div>

          {user ? (
            <div className="grid gap-4 rounded-btn border border-line bg-canvas p-4 sm:grid-cols-3">
              <UsageMeter label="Scans this month" used={user.scans_used_this_month} limit={user.monthly_scan_quota} />
              <UsageMeter
                label="AI checks this month"
                used={user.probes_used_this_month ?? 0}
                limit={user.monthly_probe_quota ?? currentPlan?.monthly_probe_quota ?? 0}
                note={currentPlan?.allow_byok ? "Plus unlimited with your own API keys" : undefined}
              />
              <UsageMeter
                label="Brands on a schedule"
                used={user.scheduled_brands ?? schedules.length}
                limit={user.max_brands ?? currentPlan?.max_brands ?? 1}
              />
            </div>
          ) : (
            currentPlan && (
              <div className="grid gap-3 rounded-btn border border-line bg-canvas p-4 sm:grid-cols-3">
                <div>
                  <div className="text-caption text-muted">Scans per month</div>
                  <div className="mt-0.5 text-body font-semibold tabular-nums text-ink">
                    {currentPlan.monthly_scan_quota.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-caption text-muted">AI checks per month</div>
                  <div className="mt-0.5 text-body font-semibold tabular-nums text-ink">
                    {currentPlan.monthly_probe_quota.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-caption text-muted">Questions per scan</div>
                  <div className="mt-0.5 text-body font-semibold tabular-nums text-ink">
                    Up to {currentPlan.max_prompts_per_scan}
                  </div>
                </div>
              </div>
            )
          )}

          {user?.subscription_open ? (
            <Button type="button" size="sm" disabled={checkoutLoading !== null} onClick={() => void handleUpgrade(activeTier)}>Manage billing or cancel</Button>
          ) : !health?.billing_ready ? (
            <p className="text-body-sm text-ink-2">Free beta · Paid plans are not available yet.</p>
          ) : user && activeTier !== "agency" && (
            <div className="flex flex-wrap items-center gap-2">
              {(["starter", "growth", "agency"] as PlanTier[])
                .filter((t) => t !== activeTier)
                .map((tier) => (
                  <Button
                    key={tier}
                    type="button"
                    size="sm"
                    variant={tier === "growth" ? "primary" : "secondary"}
                    disabled={checkoutLoading !== null}
                    onClick={() => void handleUpgrade(tier)}
                  >
                    {checkoutLoading === tier && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Upgrade to {tierLabel(tier)}</span>
                  </Button>
                ))}
            </div>
          )}
          {billingNotice && <p className="text-caption text-ink-2">{billingNotice}</p>}
        </section>

        {/* 3. Scheduled scans */}
        <section id="schedules" className="space-y-4 rounded-card border border-line bg-surface p-5 sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 text-title-sm text-ink">
              <CalendarClock className="h-4 w-4 text-accent-ink" aria-hidden />
              <span>Scheduled scans</span>
            </h2>
            <p className="mt-1 text-body-sm text-ink-2">
              Recurring checks managed from Trends. Pause or remove schedules below.
            </p>
          </div>

          {digestError && <p role="alert" className="text-body-sm text-error-ink">{digestError}</p>}
          {loadingSchedules ? (
            <p className="text-body-sm text-muted">Loading schedules…</p>
          ) : schedules.length === 0 ? (
            <p className="rounded-btn border border-dashed border-line px-4 py-3 text-body-sm text-ink-2">
              No scheduled scans yet. Enable a weekly re-scan inside any brand&apos;s Trends tab.
            </p>
          ) : (
            <ul className="divide-y divide-line rounded-btn border border-line bg-canvas">
              {schedules.map((sched) => (
                <li key={sched.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-body-sm font-medium text-ink">
                      {sched.brand_name} · <span className="capitalize">{sched.cadence}</span>
                    </div>
                    <div className="truncate font-mono text-caption text-muted">{sched.url}</div>
                  </div>
                  {(health?.email_ready || sched.digest === "weekly") && (
                    <label className="flex items-center gap-2 text-body-sm text-ink">
                      <input type="checkbox" checked={sched.digest === "weekly"} disabled={savingDigest}
                        onChange={async event => {
                          const enabled = event.target.checked;
                          setSavingDigest(true);
                          setDigestError("");
                          try {
                            await setWeeklyEmail(sched.id, enabled);
                            setSchedules(items => items.map(item => item.id === sched.id
                              ? { ...item, digest: enabled ? "weekly" : "" } : item));
                          } catch {
                            setDigestError("Could not update weekly emails. Please try again.");
                          } finally {
                            setSavingDigest(false);
                          }
                        }} />
                      Email my weekly score and change summary
                    </label>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleDeleteSchedule(sched.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-error-ink" aria-hidden />
                    <span>Remove</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 4. Account */}
        <section id="account" className="space-y-3 rounded-card border border-line bg-surface p-5 sm:p-6">
          <h2 className="text-title-sm text-ink">Account</h2>
          {user ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-body-sm text-ink-2">
                  Signed in as <strong className="font-medium text-ink">{user.email}</strong>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setPwOpen((v) => !v);
                      setPwError(null);
                    }}
                  >
                    {pwOpen ? "Cancel" : "Change password"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setAuthSession(null, null)}
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden />
                    <span>Sign out</span>
                  </Button>
                </div>
              </div>

              {pwSuccess && (
                <p className="text-caption text-success-ink">
                  Password updated and older sessions signed out.
                </p>
              )}

              {pwOpen && (
                <form
                  onSubmit={(e) => void handleChangePassword(e)}
                  className="grid gap-3 rounded-btn border border-line bg-canvas p-4 sm:grid-cols-3 sm:items-end"
                >
                  <div>
                    <label className="mb-1 block text-caption font-medium text-ink-2">
                      Current password
                    </label>
                    <Input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      autoComplete="current-password"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-caption font-medium text-ink-2">
                      New password (8+ chars)
                    </label>
                    <Input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                    />
                  </div>
                  <Button type="submit" size="sm" variant="primary" disabled={pwBusy}>
                    {pwBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Save password</span>
                  </Button>
                  {pwError && (
                    <p role="alert" className="text-caption text-error-ink sm:col-span-3">
                      {pwError}
                    </p>
                  )}
                </form>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/login"
                className="inline-flex h-8 items-center rounded-btn bg-accent-solid px-3 text-body-sm font-medium text-white hover:bg-accent-hover dark:text-accent-fg"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="inline-flex h-8 items-center rounded-btn border border-line bg-canvas px-3 text-body-sm font-medium text-ink hover:bg-neutral-subtle"
              >
                Create free account
              </Link>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
