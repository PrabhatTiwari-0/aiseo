"use client";

import { useEffect, useRef, useState } from "react";

import { useAiseoStore } from "@/store/useAiseoStore";

/** Animate a number from its previous value (0 on first render) to `target`; instant under reduced motion. */
export function useCountUp(target: number | null, durationMs = 900) {
  const reducedMotion = useAiseoStore((s) => s.reducedMotion);
  const [value, setValue] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    if (target === null) {
      current.current = 0;
      setValue(0);
      return;
    }
    if (reducedMotion) {
      current.current = target;
      setValue(target);
      return;
    }
    const from = current.current;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (target - from) * eased);
      current.current = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs, reducedMotion]);

  return value;
}
