"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { AuthShell, DefaultAuthAside, type AuthScene } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AUTH_TOKEN_KEY, quickAudit, registerUser, startStripeCheckout } from "@/lib/api";
import { findingsFromResult, fixesFromResult } from "@/lib/findings";
import type { PlanTier, QuickAuditResponse } from "@/types/aiseo";

const PLAN_LABELS: Record<PlanTier, string> = {
  free: "Free",
  starter: "Starter",
  growth: "Growth",
  agency: "Agency",
};

function SignupContent() {
  const searchParams = useSearchParams();
  const urlParam = searchParams.get("url");
  const planParam = searchParams.get("plan") as PlanTier | null;
  const rawNext = searchParams.get("next");
  const nextPath = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.includes("\\") ? rawNext : null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [xray, setXray] = useState<QuickAuditResponse | null>(null);
  const [xrayLoading, setXrayLoading] = useState(false);

  useEffect(() => {
    if (!urlParam) return;
    let active = true;
    setXrayLoading(true);
    quickAudit(urlParam)
      .then((res) => {
        if (active) setXray(res);
      })
      .catch(() => {
        // Silent: right-hand summary gracefully falls back to the URL label.
      })
      .finally(() => {
        if (active) setXrayLoading(false);
      });
    return () => {
      active = false;
    };
  }, [urlParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 8 || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await registerUser({
        email: email.trim(),
        password,
        name: name.trim() || undefined,
      });
      if (typeof window !== "undefined") {
        window.localStorage.setItem(AUTH_TOKEN_KEY, res.access_token);
      }
      if (planParam && planParam !== "free") {
        const checkoutUrl = await startStripeCheckout(planParam, searchParams.get("annual") === "1").catch(() => null);
        if (checkoutUrl && typeof window !== "undefined") {
          window.location.href = checkoutUrl;
          return;
        }
        window.location.replace("/workspace/settings#billing");
        return;
      }
      window.location.replace(urlParam ? `/workspace?url=${encodeURIComponent(urlParam)}` : (nextPath ?? "/workspace"));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not create account";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const alreadyRegistered = error && /already exists|409/i.test(error);

  const fixes = xray ? fixesFromResult(xray) : [];
  const gain = fixes.reduce((sum, f) => sum + f.points_lost, 0);
  const site = urlParam ? urlParam.replace(/^https?:\/\//i, "").replace(/^www\./, "").replace(/\/$/, "") : "";

  // The stall on the right shows the visitor's own site once their free check is back.
  const scene: AuthScene | undefined = xray
    ? {
        findings: findingsFromResult(xray),
        siteLabel: site,
        phase: "result",
        label: `Lens reading ${site}: ${findingsFromResult(xray)
          .map((f) => f.label)
          .join("; ")}`,
      }
    : undefined;

  const aside = urlParam ? (
    <div>
      <h2 className="font-display text-[22px] font-medium leading-tight tracking-[-0.03em] text-ink">
        {xray ? (
          <>
            {site} scores <span className="tabular-nums">{xray.readiness_score}</span>/100
          </>
        ) : (
          <>Your check for {site}</>
        )}
      </h2>
      {xrayLoading ? (
        <p className="mt-3 flex items-center gap-2 text-[14px] text-ink-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          <span>Loading your check…</span>
        </p>
      ) : xray && fixes.length > 0 ? (
        <>
          <p className="mt-2 text-[14px] text-ink-2">
            {fixes.length} {fixes.length === 1 ? "thing" : "things"} to fix, worth up to +{gain} points:
          </p>
          <ul className="mt-3 space-y-2 text-[14px]">
            {fixes.map((f) => (
              <li key={f.key} className="flex items-center justify-between gap-3 text-ink">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${f.severity === "bad" ? "border border-muted" : "bg-warning"}`}
                  />
                  <span className="truncate">{f.label}</span>
                </span>
                <span className="shrink-0 tabular-nums text-success-ink">+{f.points_lost}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-2 text-[14px] text-ink-2">Your site is saved and ready for the full workspace scan.</p>
      )}
      <p className="mt-4 border-t border-line/70 pt-4 text-[14px] leading-relaxed text-ink-2">
        Create a free account to see your fixes. Live AI answers require a connected engine.
      </p>
    </div>
  ) : planParam && PLAN_LABELS[planParam] ? (
    <div>
      <h2 className="font-display text-[22px] font-medium leading-tight tracking-[-0.03em] text-ink">
        You&apos;re starting {PLAN_LABELS[planParam]}
      </h2>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
        After creating your account, you&apos;ll continue directly into billing setup or your workspace.
      </p>
    </div>
  ) : (
    <DefaultAuthAside />
  );

  return (
    <AuthShell
      title="Create your free account"
      subtitle="Save your site checks and get step-by-step fixes."
      aside={aside}
      scene={scene}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="signup-email" className="mb-1.5 block text-[13px] font-medium text-ink">
            Email
          </label>
          <Input
            id="signup-email"
            type="email"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@yourbusiness.com"
            autoComplete="email"
          />
          {alreadyRegistered && (
            <p role="alert" className="mt-1.5 text-[12px] text-error">
              That email already has an account.{" "}
              <Link href="/login" className="font-medium underline">
                Sign in instead
              </Link>
            </p>
          )}
        </div>

        <div>
          <label htmlFor="signup-password" className="mb-1.5 block text-[13px] font-medium text-ink">
            Password
          </label>
          <Input
            id="signup-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            autoComplete="new-password"
          />
          <p className="mt-1 text-[12px] text-muted">Minimum 8 characters.</p>
        </div>

        <div>
          <label htmlFor="signup-name" className="mb-1.5 block text-[13px] font-medium text-ink">
            Name <span className="font-normal text-muted">(optional)</span>
          </label>
          <Input
            id="signup-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Rivera"
            autoComplete="name"
          />
        </div>

        {error && !alreadyRegistered && (
          <p role="alert" className="text-[13px] text-error">
            {error}
          </p>
        )}

        <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{loading ? "Creating account…" : "Create account"}</span>
          {!loading && <ArrowRight className="h-4 w-4" />}
        </Button>

        <p className="text-center text-[13px] text-ink-2">
          Already have an account?{" "}
          <Link
            href={
              urlParam
                ? `/login?url=${encodeURIComponent(urlParam)}`
                : planParam
                  ? `/login?plan=${encodeURIComponent(planParam)}${searchParams.get("annual") === "1" ? "&annual=1" : ""}`
                  : nextPath
                    ? `/login?next=${encodeURIComponent(nextPath)}`
                    : "/login"
            }
            className="font-medium text-accent hover:underline"
          >
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <SignupContent />
    </Suspense>
  );
}
