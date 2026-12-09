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
    bg: "#FAFAFA",
    surface: "#FFFFFF",
    surface2: "#F4F4F5",
    border: "#E4E4E7",
    ringFloor: "#D4D4D8",
    accent: "#059669",
    accentHover: "#047857",
    ink: "#09090B",
    muted: "#71717A",
    success: "#10B981",
    warning: "#F59E0B",
    error: "#EF4444",
  },
  dark: {
    theme: "dark",
    bg: "#0A0C0A",
    surface: "#121512",
    surface2: "#181C18",
    border: "#222722",
    ringFloor: "#1C241E",
    accent: "#10B981",
    accentHover: "#34D399",
    ink: "#F4F5F4",
    muted: "#788078",
    success: "#10B981",
    warning: "#F59E0B",
    error: "#EF4444",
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
