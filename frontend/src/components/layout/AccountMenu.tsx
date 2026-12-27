"use client";

import { LayoutDashboard, LogOut, Settings, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { PLAN_NAME, initialsFor } from "@/lib/useSessionUser";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { UserProfile } from "@/types/aiseo";

/** Initials button + popover for a signed-in visitor on the marketing pages. */
export function AccountMenu({ user }: { user: UserProfile }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const setAuthSession = useAiseoStore((s) => s.setAuthSession);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  const displayName = user.name?.trim() || user.email.split("@")[0];
  const canUpgrade = user.plan_tier !== "agency";
  const itemClass =
    "flex min-h-[38px] w-full items-center gap-2.5 rounded-[8px] px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink";

  return (
    <div ref={ref} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Account: ${displayName}, ${PLAN_NAME[user.plan_tier]} plan`}
        title={displayName}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line/80 bg-subtle text-[12px] font-semibold tracking-wide text-ink transition-colors hover:border-ai/60"
      >
        {initialsFor(user)}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-50 w-64 rounded-[14px] border border-line bg-surface p-1.5 shadow-quiet-lg">
          <div className="px-2.5 pb-2.5 pt-2">
            <div className="truncate text-[13px] font-semibold text-ink">{displayName}</div>
            <div className="truncate text-[12px] text-muted">{user.email}</div>
            <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
              <span className="text-ink-2">
                <span className="font-medium text-ink">{PLAN_NAME[user.plan_tier]}</span> plan
              </span>
              {canUpgrade && (
                <Link
                  href="/pricing"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 font-medium text-success-ink hover:underline"
                >
                  <Sparkles className="h-3 w-3" aria-hidden />
                  Upgrade
                </Link>
              )}
            </div>
          </div>
          <div className="border-t border-line/70 pt-1.5">
            <Link href="/workspace" onClick={() => setOpen(false)} className={itemClass}>
              <LayoutDashboard className="h-4 w-4" aria-hidden />
              Workspace
            </Link>
            <Link href="/workspace/settings" onClick={() => setOpen(false)} className={itemClass}>
              <Settings className="h-4 w-4" aria-hidden />
              Settings &amp; plan
            </Link>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setAuthSession(null, null);
              }}
              className={itemClass}
            >
              <LogOut className="h-4 w-4" aria-hidden />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
