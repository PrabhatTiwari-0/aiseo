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
    bg: "#F7F7F4",
    surface: "#FFFFFF",
    surface2: "#F0F0EC",
    border: "#E6E7E1",
    ringFloor: "#E0E2DB",
    accent: "#687B69",
    accentHover: "#536653",
    ink: "#171916",
    muted: "#929790",
    success: "#28845A",
    warning: "#B77A32",
    error: "#C34D4D",
  },
  dark: {
    theme: "dark",
    bg: "#111310",
    surface: "#191C18",
    surface2: "#20241F",
    border: "#30352E",
    ringFloor: "#272C25",
    accent: "#91A68D",
    accentHover: "#A4B8A0",
    ink: "#F3F4EF",
    muted: "#A4AAA1",
    success: "#3FA073",
    warning: "#D19146",
    error: "#D96565",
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
