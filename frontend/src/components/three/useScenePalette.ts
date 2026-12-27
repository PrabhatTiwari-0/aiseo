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
    bg: "#F7F8F4",
    surface: "#FFFFFF",
    surface2: "#EEF1EB",
    border: "#D3DCD5",
    ringFloor: "#D9D7E8",
    accent: "#059669",
    accentHover: "#047857",
    ink: "#13231E",
    muted: "#586A62",
    success: "#10B981",
    warning: "#F59E0B",
    error: "#EF4444",
  },
  dark: {
    theme: "dark",
    bg: "#101817",
    surface: "#16211F",
    surface2: "#1B2926",
    border: "#354540",
    ringFloor: "#22302C",
    accent: "#80E9BD",
    accentHover: "#A0F6D2",
    ink: "#F6F7F0",
    muted: "#98ADA4",
    success: "#80E9BD",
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
