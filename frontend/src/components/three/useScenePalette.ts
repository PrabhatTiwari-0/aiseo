"use client";

import { useEffect, useState } from "react";

import { useAiseoStore, type ThemeMode } from "@/store/useAiseoStore";

export interface ScenePalette {
  theme: ThemeMode;
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  ringFloor: string;
  accent: string;
  accentHover: string;
  ink: string;
  muted: string;
  success: string;
  warning: string;
  error: string;
}

const PALETTES: Record<ThemeMode, ScenePalette> = {
  light: {
    theme: "light",
    bg: "#F6F5FB",
    surface: "#FFFFFF",
    surface2: "#F0EFF7",
    border: "#E3E2EE",
    ringFloor: "#D9D7E8",
    accent: "#059669",
    accentHover: "#047857",
    ink: "#0B0D17",
    muted: "#687089",
    success: "#10B981",
    warning: "#F59E0B",
    error: "#EF4444",
  },
  dark: {
    theme: "dark",
    bg: "#07090F",
    surface: "#0D111B",
    surface2: "#121826",
    border: "#1E2636",
    ringFloor: "#161D2C",
    accent: "#34D399",
    accentHover: "#6EE7B7",
    ink: "#EEF2F7",
    muted: "#8592AA",
    success: "#34D399",
    warning: "#FFB547",
    error: "#FF6B6B",
  },
};

/**
 * Returns Quiet Intelligence palette tokens synchronized with the active theme
 * or an explicit theme override (e.g. light-only marketing surface).
 */
export function useScenePalette(themeOverride?: ThemeMode): ScenePalette {
  const storeTheme = useAiseoStore((s) => s.theme);
  const active = themeOverride ?? storeTheme;
  return PALETTES[active];
}

/**
 * Tracks OS `prefers-reduced-motion` combined with workspace reduced-motion state.
 */
export function usePrefersReducedMotion(): boolean {
  const storeReduced = useAiseoStore((s) => s.reducedMotion);
  const [osReduced, setOsReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setOsReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setOsReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return storeReduced || osReduced;
}
