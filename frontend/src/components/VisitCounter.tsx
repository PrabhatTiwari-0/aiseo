"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export function VisitCounter() {
  const path = usePathname();
  const previous = useRef("");
  useEffect(() => {
    if (previous.current === path) return;
    previous.current = path;
    if (navigator.doNotTrack === "1") return;
    const page = path === "/" ? "home" : path === "/signup" ? "signup" : null;
    if (page) void fetch(`/api/visits/${page}`, {
      method: "POST", credentials: "omit", referrerPolicy: "no-referrer", keepalive: true,
    }).catch(() => {});
  }, [path]);
  return null;
}
