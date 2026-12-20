import { create } from "zustand";

const TOUR_DONE_KEY = "opticgeo.lens.tourDone";
const TIPS_SEEN_KEY = "opticgeo.lens.tipsSeen";

type LensState = {
  tourOpen: boolean;
  step: number;
  /** True when the person asked for the tour, so focus can move into it. */
  userStarted: boolean;
  startTour: (userStarted?: boolean) => void;
  setStep: (step: number) => void;
  closeTour: () => void;
};

export const useLens = create<LensState>((set) => ({
  tourOpen: false,
  step: 0,
  userStarted: false,
  startTour: (userStarted = false) => set({ tourOpen: true, step: 0, userStarted }),
  setStep: (step) => set({ step }),
  closeTour: () => set({ tourOpen: false, step: 0, userStarted: false }),
}));

export function readTourDone(): boolean {
  try {
    return window.localStorage.getItem(TOUR_DONE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeTourDone() {
  try {
    window.localStorage.setItem(TOUR_DONE_KEY, "1");
  } catch {
    /* storage unavailable: the tour may show again, which is harmless */
  }
}

export function readTipsSeen(): Set<string> {
  try {
    const raw = window.localStorage.getItem(TIPS_SEEN_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function writeTipsSeen(seen: Set<string>) {
  try {
    window.localStorage.setItem(TIPS_SEEN_KEY, JSON.stringify([...seen]));
  } catch {
    /* ignore */
  }
}
