"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { loginUser, registerUser } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";

export function AuthModal() {
  const open = useAiseoStore((s) => s.authModalOpen);
  const setAuthModalOpen = useAiseoStore((s) => s.setAuthModalOpen);
  const setAuthSession = useAiseoStore((s) => s.setAuthSession);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res =
        mode === "register"
          ? await registerUser({ email: email.trim(), password, name: name.trim() })
          : await loginUser({ email: email.trim(), password });
      setAuthSession(res.access_token, res.user);
      setAuthModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => setAuthModalOpen(false)}
      title={mode === "login" ? "Sign in to OpticGEO" : "Create your OpticGEO account"}
      description="Save your scans, track your AI visibility over time, and get your fix list."
    >
      <div className="mb-4 flex gap-1 rounded-[8px] border border-line bg-subtle p-1 text-[12px]">
        {(["login", "register"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              setMode(tab);
              setError(null);
            }}
            className={`flex-1 rounded-[6px] py-1.5 font-medium transition-colors ${
              mode === tab ? "bg-surface text-ink shadow-quiet" : "text-ink-2 hover:text-ink"
            }`}
          >
            {tab === "login" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === "register" && (
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink">Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex Rivera"
              autoComplete="name"
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-[12px] font-medium text-ink">Work Email</label>
          <Input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="founder@company.com"
            autoComplete="email"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="block text-[12px] font-medium text-ink">Password</label>
            {mode === "login" && (
              <Link
                href="/forgot-password"
                onClick={() => setAuthModalOpen(false)}
                className="text-[11px] text-accent hover:underline"
              >
                Forgot password?
              </Link>
            )}
          </div>
          <Input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
          {mode === "register" && (
            <p className="mt-1 text-[11px] text-muted">Minimum 8 characters.</p>
          )}
        </div>

        {error && (
          <div className="rounded-[8px] border border-error/40 bg-error/10 px-3 py-2 text-[12px] text-error">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setAuthModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={loading}>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{mode === "login" ? "Sign in" : "Create account"}</span>
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
