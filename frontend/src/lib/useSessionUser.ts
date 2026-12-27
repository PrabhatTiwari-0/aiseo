"use client";

import { useEffect, useState } from "react";

import { fetchMe, getStoredToken } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { PlanTier, UserProfile } from "@/types/aiseo";

export type SessionState =
  /** Not known yet (server render, first paint, or the profile is loading). Render neutral UI. */
  | { status: "loading"; user: null }
  | { status: "guest"; user: null }
  | { status: "user"; user: UserProfile };

/** Tracks one in-flight /me request so several components on a page share it. */
let pending: Promise<void> | null = null;
/** The profile couldn't be loaded for a reason other than a rejected token (e.g. API unreachable). */
let profileUnavailable = false;

/**
 * Who is looking at this page. Marketing pages use it to swap "Sign in / Check my site" for the
 * visitor's workspace and plan. The token lives in localStorage, so the answer is only known
 * after mount; until then the status is "loading" and the server and client render the same.
 */
export function useSessionUser(): SessionState {
  const user = useAiseoStore((s) => s.user);
  const [mounted, setMounted] = useState(false);
  const [, setChecked] = useState(0);

  useEffect(() => {
    setMounted(true);
    const token = getStoredToken();
    if (!token || useAiseoStore.getState().user) return;
    let active = true;
    if (!pending) {
      pending = fetchMe(token)
        .then((u) => useAiseoStore.getState().setAuthSession(token, u))
        .catch((err) => {
          if (err instanceof Error && err.message === "Not authenticated") {
            // Expired or revoked token: forget it and show the guest view.
            useAiseoStore.getState().setAuthSession(null, null);
          } else {
            // Network trouble: keep the saved session for next time, show the guest view for now.
            profileUnavailable = true;
          }
        })
        .finally(() => {
          pending = null;
        });
    }
    // Every caller waits on the same request, then re-renders (a failed /me leaves the store's
    // user null, which on its own wouldn't trigger a render).
    pending.then(() => {
      if (active) setChecked((n) => n + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  if (user) return { status: "user", user };
  // Read the token each render (after mount) so signing out flips straight to the guest view.
  if (!mounted || (getStoredToken() && !profileUnavailable)) return { status: "loading", user: null };
  return { status: "guest", user: null };
}

export const PLAN_NAME: Record<PlanTier, string> = {
  free: "Free",
  starter: "Starter",
  growth: "Growth",
  agency: "Agency",
};

export const PLAN_ORDER: PlanTier[] = ["free", "starter", "growth", "agency"];

export function initialsFor(user: Pick<UserProfile, "name" | "email">): string {
  const source = user.name?.trim() || user.email.split("@")[0];
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const letters = parts.length >= 2 ? parts[0][0] + parts[1][0] : source.slice(0, 2);
  return letters.toUpperCase();
}
