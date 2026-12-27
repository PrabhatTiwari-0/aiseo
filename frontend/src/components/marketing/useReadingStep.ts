"use client";

import { useEffect, useRef, useState } from "react";

// Derive the step from the current scroll position, including when a jump skips whole steps.
export function useReadingStep() {
  const list = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const node = list.current;
    if (!node) return;
    const desktop = matchMedia("(min-width: 1024px) and (min-height: 560px) and (prefers-reduced-motion: no-preference)");
    let frame = 0;
    const read = () => {
      frame = 0;
      if (!desktop.matches) return;
      let index = 0;
      Array.from(node.children).forEach((step, i) => {
        if (step.getBoundingClientRect().top <= innerHeight * 0.5) index = i;
      });
      setActive(index);
    };
    const queue = () => {
      if (!frame && desktop.matches) frame = requestAnimationFrame(read);
    };
    const observer = new ResizeObserver(queue);
    observer.observe(document.body);
    observer.observe(node);
    desktop.addEventListener("change", queue);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    window.addEventListener("pageshow", queue);
    read();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      desktop.removeEventListener("change", queue);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      window.removeEventListener("pageshow", queue);
    };
  }, []);
  return { list, active };
}
