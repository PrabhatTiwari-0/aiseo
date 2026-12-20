"use client";

import { useEffect } from "react";

/**
 * Lights the home page as you scroll: each section's top edge catches AI's light when it
 * arrives, headings come into focus like a lens, and cards rise in. Content is fully visible
 * without JavaScript or with reduced motion; nothing is hidden until this runs.
 *
 * Mark-up: `data-scene` on a section, `data-reveal="focus" | "rise"` on an element,
 * `data-reveal-stagger` on a parent whose children should arrive one after another.
 */
export function ScrollReveal() {
  useEffect(() => {
    const root = document.documentElement;
    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    document.querySelectorAll<HTMLElement>("[data-reveal-stagger]").forEach((group) => {
      Array.from(group.children).forEach((child, i) => {
        (child as HTMLElement).style.setProperty("--i", String(Math.min(i, 8)));
      });
    });

    // A stagger group is watched as one: its children light together (one after another by --i),
    // including cards parked off-screen in a sideways swipe row on phones.
    const targets = Array.from(
      document.querySelectorAll<HTMLElement>("[data-scene], [data-reveal], [data-reveal-stagger]"),
    );
    const light = (el: Element) => {
      el.classList.add("is-lit");
      if (el.hasAttribute("data-reveal-stagger")) {
        for (const child of Array.from(el.children)) child.classList.add("is-lit");
      }
    };

    // Anything already on screen (or above it, after a reload mid-page) starts lit: no flash.
    const fold = window.innerHeight * 0.92;
    for (const el of targets) {
      if (el.getBoundingClientRect().top < fold) light(el);
    }
    root.dataset.reveal = "on";

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          light(entry.target);
          io.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.08 },
    );
    for (const el of targets) if (!el.classList.contains("is-lit")) io.observe(el);

    return () => {
      io.disconnect();
      delete root.dataset.reveal;
    };
  }, []);

  return null;
}
