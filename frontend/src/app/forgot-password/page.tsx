"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { forgotPassword, resetPassword } from "@/lib/api";

function ForgotPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") ?? "";

  const [email, setEmail] = useState("");
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await forgotPassword(email.trim());
      setSentMessage(res.message);
      if (res.reset_token) {
        setToken(res.reset_token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reset link.");
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim() || newPassword.length < 8 || loading) return;
    setLoading(true);
    setError(null);
    try {
      await resetPassword(token.trim(), newPassword);
      router.push("/login?reset=1");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setLoading(false);
    }
  };

  const showingResetStep = Boolean(token);

  return (
    <AuthShell
      title={showingResetStep ? "Set a new password" : "Reset your password"}
      subtitle={
        showingResetStep
          ? "Choose a new password of at least 8 characters."
          : "Enter your account email to request a password reset."
      }
    >
      {sentMessage && (
        <div className="mb-4 rounded-[8px] border border-line bg-surface px-3.5 py-2.5 text-[13px] text-ink-2">
          {sentMessage}
        </div>
      )}

      {!showingResetStep ? (
        <form onSubmit={handleRequestReset} className="space-y-4">
          <div>
            <label htmlFor="reset-email" className="mb-1.5 block text-[13px] font-medium text-ink">
              Work email
            </label>
            <Input
              id="reset-email"
              type="email"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="founder@company.com"
              autoComplete="email"
            />
          </div>

          {error && (
            <p role="alert" className="text-[13px] text-error">
              {error}
            </p>
          )}

          <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{loading ? "Checking…" : "Send reset instructions"}</span>
            {!loading && <ArrowRight className="h-4 w-4" />}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleCompleteReset} className="space-y-4">
          <div>
            <label htmlFor="new-password" className="mb-1.5 block text-[13px] font-medium text-ink">
              New password
            </label>
            <Input
              id="new-password"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
            />
            <p className="mt-1 text-[12px] text-muted">Minimum 8 characters.</p>
          </div>

          {error && (
            <p role="alert" className="text-[13px] text-error">
              {error}
            </p>
          )}

          <Button type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{loading ? "Updating password…" : "Update password"}</span>
            {!loading && <ArrowRight className="h-4 w-4" />}
          </Button>
        </form>
      )}

      <p className="mt-4 text-center text-[13px] text-ink-2">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <ForgotPasswordContent />
    </Suspense>
  );
}
