"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { AuthShell, DefaultAuthAside } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AUTH_TOKEN_KEY, loginUser, startStripeCheckout } from "@/lib/api";
import type { PlanTier } from "@/types/aiseo";

const PAID_PLANS = new Set<PlanTier>(["starter", "growth", "agency"]);

function LoginContent() {
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("url");
  const planParam = searchParams.get("plan") as PlanTier | null;
  const resetSuccess = searchParams.get("reset") === "1";
  // Where to return after signing in (e.g. the workspace view the visitor was on). Same-site paths only.
  const rawNext = searchParams.get("next");
  const nextPath = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.includes("\\") ? rawNext : null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastBrand, setLastBrand] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("aiseo.lastBrand");
      if (saved) setLastBrand(saved);
    } catch {
      // Ignore storage failures.
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await loginUser({ email: email.trim(), password });
      if (typeof window !== "undefined") {
        window.localStorage.setItem(AUTH_TOKEN_KEY, res.access_token);
      }
      if (planParam && PAID_PLANS.has(planParam)) {
        const checkoutUrl = await startStripeCheckout(planParam, searchParams.get("annual") === "1").catch(() => null);
        if (checkoutUrl && typeof window !== "undefined") {
          window.location.href = checkoutUrl;
          return;
        }
        window.location.replace("/workspace/settings#billing");
        return;
      }
      window.location.replace(nextUrl ? `/workspace?url=${encodeURIComponent(nextUrl)}` : (nextPath ?? "/workspace"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  };

  const aside = lastBrand ? (
    <div>
      <h2 className="font-display text-[22px] font-medium leading-tight tracking-[-0.03em] text-ink">{lastBrand}</h2>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
        Sign in to resume tracking your scans, verified readiness gains, and outreach pipeline.
      </p>
    </div>
  ) : (
    <DefaultAuthAside />
  );

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to open your saved AI visibility scans and fix checklist."
      aside={aside}
    >
      {resetSuccess && (
        <div className="mb-4 rounded-[8px] border border-success/40 bg-success/10 px-3.5 py-2.5 text-[13px] text-success">
          Password updated. Sign in with your new password.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-[13px] font-medium text-ink">
            Email
          </label>
          <Input
            id="login-email"
            type="email"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@yourbusiness.com"
            autoComplete="email"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="login-password" className="block text-[13px] font-medium text-ink">
              Password
            </label>
            <Link href="/forgot-password" className="text-[12px] text-accent hover:underline">
              Forgot password?
            </Link>
          </div>
          <Input
            id="login-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
            autoComplete="current-password"
          />
        </div>

        {error && (
          <p role="alert" className="text-[13px] text-error">
            {error}
          </p>
        )}

        <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{loading ? "Signing in…" : "Sign in"}</span>
          {!loading && <ArrowRight className="h-4 w-4" />}
        </Button>

        <p className="text-center text-[13px] text-ink-2">
          New to OpticGEO?{" "}
          <Link
            href={
              nextUrl
                ? `/signup?url=${encodeURIComponent(nextUrl)}`
                : planParam
                  ? `/signup?plan=${encodeURIComponent(planParam)}${searchParams.get("annual") === "1" ? "&annual=1" : ""}`
                  : nextPath
                    ? `/signup?next=${encodeURIComponent(nextPath)}`
                    : "/signup"
            }
            className="font-medium text-accent hover:underline"
          >
            Create a free account
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <LoginContent />
    </Suspense>
  );
}
