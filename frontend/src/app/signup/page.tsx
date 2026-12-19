"use client";

import { AlertTriangle, ArrowRight, Loader2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { AuthShell, DefaultAuthAside } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AUTH_TOKEN_KEY, quickAudit, registerUser, startStripeCheckout } from "@/lib/api";
import type { PlanTier, QuickAuditResponse } from "@/types/aiseo";

const PLAN_LABELS: Record<PlanTier, string> = {
  free: "Free",
  starter: "Starter",
  growth: "Growth",
  agency: "Agency",
};

function SignupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlParam = searchParams.get("url");
  const planParam = searchParams.get("plan") as PlanTier | null;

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
        const checkoutUrl = await startStripeCheckout(planParam).catch(() => null);
        if (checkoutUrl && typeof window !== "undefined") {
          window.location.href = checkoutUrl;
          return;
        }
        router.push(`/workspace?plan=${encodeURIComponent(planParam)}`);
        return;
      }
      router.push(urlParam ? `/workspace?url=${encodeURIComponent(urlParam)}` : "/workspace");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not create account";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const alreadyRegistered = error && /already exists|409/i.test(error);

  const aside = urlParam ? (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-[#A1A8A1]">Your X-ray for {urlParam}</span>
        {xray && (
          <span className="font-mono text-[13px] font-semibold tabular-nums text-[#34D399]">
            Readiness {xray.readiness_score}/100
          </span>
        )}
      </div>

      {xrayLoading ? (
        <div className="flex items-center gap-2 text-[13px] text-[#A1A8A1]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#34D399]" />
          <span>Loading your audit summary…</span>
        </div>
      ) : xray && xray.top_issues.length > 0 ? (
        <ul className="space-y-2 text-[13px]">
          {xray.top_issues.slice(0, 3).map((issue) => (
            <li key={issue.label} className="flex items-start gap-2 text-[#D4D4D8]">
              <AlertTriangle
                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                  issue.severity === "bad" ? "text-[#F87171]" : "text-[#FBBF24]"
                }`}
                aria-hidden
              />
              <span>{issue.label}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-[#D4D4D8]">
          Your site URL is saved and ready for the full workspace scan.
        </p>
      )}

      <p className="border-t border-white/10 pt-3 text-[13px] text-[#A1A8A1]">
        Create your free account to unlock copy-paste fixes and see what AI tells buyers about your site.
      </p>
    </div>
  ) : planParam && PLAN_LABELS[planParam] ? (
    <div className="space-y-2.5">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-[#34D399]">
        <Sparkles className="h-3 w-3" aria-hidden />
        {PLAN_LABELS[planParam]} plan selected
      </span>
      <h2 className="text-[20px] font-semibold text-[#F4F5F4]">
        You&apos;re starting {PLAN_LABELS[planParam]}
      </h2>
      <p className="text-[13.5px] leading-relaxed text-[#D4D4D8]">
        After creating your account, you&apos;ll continue directly into billing setup or your workspace.
      </p>
    </div>
  ) : (
    <DefaultAuthAside />
  );

  return (
    <AuthShell
      title="Create your free account"
      subtitle="Keep your scans, get copy-paste fixes, and track whether AI recommends you."
      aside={aside}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="signup-email" className="mb-1.5 block text-[13px] font-medium text-ink">
            Work email
          </label>
          <Input
            id="signup-email"
            type="email"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="founder@company.com"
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
                  ? `/login?plan=${encodeURIComponent(planParam)}`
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
