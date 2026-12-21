"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { LensMascot, type LensMood } from "@/components/lens/LensMascot";
import {
  readTipsSeen,
  readTourDone,
  useLens,
  writeTipsSeen,
  writeTourDone,
} from "@/components/lens/lensStore";
import { useAiseoStore, type ActiveWorkspace } from "@/store/useAiseoStore";

type TourStep = {
  /** Page to open for this stop; null keeps the current page. */
  tab: ActiveWorkspace | null;
  /** data-lens value of the control to highlight. */
  target: string;
  mood: LensMood;
  title: (brand: string) => string;
  body: (brand: string) => string;
};

const STEPS: TourStep[] = [
  {
    tab: "overview",
    target: "nav-overview",
    mood: "hello",
    title: () => "Hi, I'm Lens",
    body: (brand) =>
      `I'll show you how AI sees ${brand} in six quick stops. This is Overview: two numbers, how well AI can read your site and how often it recommends you.`,
  },
  {
    tab: "constellation",
    target: "nav-constellation",
    mood: "point",
    title: () => "What AI tells buyers",
    body: () =>
      "We ask AI engines the questions your buyers ask. You can see whether you were mentioned, at what rank, and who was named instead. Open any answer to read it in full.",
  },
  {
    tab: "xray",
    target: "nav-xray",
    mood: "think",
    title: () => "Can AI read your site?",
    body: () =>
      "Five checks of what AI crawlers see: whether they're allowed in, whether your text loads without JavaScript, structured data, /llms.txt, and how easy your copy is to quote.",
  },
  {
    tab: "fixes",
    target: "nav-fixes",
    mood: "point",
    title: () => "Fix the biggest gaps first",
    body: () =>
      "Fixes are sorted by how many points they add, with code ready to paste. After you ship one, press Verify and I'll re-check your live site.",
  },
  {
    tab: "outreach",
    target: "nav-outreach",
    mood: "point",
    title: () => "Get mentioned where AI looks",
    body: () =>
      "These are the outside pages AI engines cited in their answers. Getting your brand mentioned on them can help you appear in future answers.",
  },
  {
    tab: null,
    target: "lens-help",
    mood: "happy",
    title: () => "You're all set",
    body: () =>
      "Run a new scan after you make changes to see your score move. Want this tour again? Press my button up here.",
  },
];

const TIPS: Record<ActiveWorkspace, { mood: LensMood; body: string }> = {
  overview: {
    mood: "hello",
    body: "One score for whether AI can read your site and whether it recommends you. The pages on the left go deeper.",
  },
  constellation: {
    mood: "point",
    body: "Each row is a buyer question we asked AI. Open one to read the full answer and see who it named.",
  },
  xray: {
    mood: "think",
    body: "Five checks of what AI crawlers see on your site. Anything that isn't passing has a fix waiting in the Action plan.",
  },
  fixes: {
    mood: "point",
    body: "Start at the top: fixes are sorted by points. Press Verify after you ship one and I'll re-check your live site.",
  },
  outreach: {
    mood: "point",
    body: "AI engines cited these pages in their answers. Getting mentioned on them can help you appear next time.",
  },
  trends: {
    mood: "think",
    body: "Every scan adds a point here. Scan again after you ship fixes to see whether your score moved.",
  },
};

const TAB_NAMES: Record<ActiveWorkspace, string> = {
  overview: "Overview",
  constellation: "AI answers",
  xray: "Site audit",
  fixes: "Action plan",
  outreach: "Outreach",
  trends: "Trends",
};

function clearHighlight() {
  document.querySelectorAll("[data-lens-active]").forEach((el) => el.removeAttribute("data-lens-active"));
}

function highlight(target: string) {
  clearHighlight();
  const el = Array.from(document.querySelectorAll<HTMLElement>(`[data-lens="${target}"]`)).find(
    (node) => node.getClientRects().length > 0,
  );
  el?.setAttribute("data-lens-active", "true");
}

/** The speech-bubble card Lens talks from. Sits above the phone tab bar. */
function LensCard({
  mood,
  labelId,
  heading,
  children,
  footer,
  onClose,
  closeLabel,
}: {
  mood: LensMood;
  labelId: string;
  heading: ReactNode;
  children: ReactNode;
  footer: ReactNode;
  onClose: () => void;
  closeLabel: string;
}) {
  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby={labelId}
      className="fixed inset-x-3 bottom-[64px] z-40 animate-rise rounded-card border border-line bg-surface p-4 shadow-quiet-lg md:inset-x-auto md:bottom-6 md:right-6 md:w-[380px]"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        title={closeLabel}
        className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-control text-muted transition-colors hover:bg-neutral-subtle hover:text-ink"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
      <div className="flex items-center gap-3 pr-7">
        <LensMascot key={mood} mood={mood} size={56} className="-my-1 -ml-1 shrink-0" />
        <div className="min-w-0">{heading}</div>
      </div>
      <div aria-live="polite" className="mt-2 text-body-sm leading-relaxed text-ink-2">
        {children}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">{footer}</div>
    </div>
  );
}

const primaryBtn =
  "inline-flex min-h-[32px] items-center rounded-btn bg-accent-solid px-3 text-body-sm font-medium text-white transition-colors hover:bg-accent-hover dark:text-accent-fg";
const quietBtn =
  "inline-flex min-h-[32px] items-center rounded-btn px-2.5 text-body-sm font-medium text-ink-2 transition-colors hover:bg-neutral-subtle hover:text-ink";

/**
 * Lens's guided tour (first visit, or replayed from the top bar) and the
 * one-time tip on each page for people who skipped the tour.
 */
export function LensGuide() {
  const report = useAiseoStore((s) => s.report);
  const liveScanOpen = useAiseoStore((s) => s.liveScanOpen);
  const scanModalOpen = useAiseoStore((s) => s.scanModalOpen);
  const upgradeOpen = useAiseoStore((s) => s.upgradeModal.open);
  const commandOpen = useAiseoStore((s) => s.commandOpen);
  const activeWorkspace = useAiseoStore((s) => s.activeWorkspace);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);

  const { tourOpen, step, userStarted, startTour, setStep, closeTour } = useLens();

  const [tourDone, setTourDone] = useState<boolean | null>(null);
  const [tipsSeen, setTipsSeen] = useState<Set<string> | null>(null);
  const [tipReady, setTipReady] = useState(false);
  // Arrived on a specific page from a link (e.g. "Open its action plan")? Then don't start the
  // tour, which would pull them back to Overview; show that page's tip instead.
  const [deepLinked, setDeepLinked] = useState(false);

  const primaryRef = useRef<HTMLButtonElement>(null);
  const tourLabel = useId();
  const tipLabel = useId();

  const blocked = !report || liveScanOpen || scanModalOpen || upgradeOpen || commandOpen;
  const brand = report?.brand_name || "your site";

  useEffect(() => {
    setTourDone(readTourDone());
    setTipsSeen(readTipsSeen());
    const tab = new URLSearchParams(window.location.search).get("tab");
    setDeepLinked(Boolean(tab && tab !== "overview"));
  }, []);

  // First visit with a report on screen: Lens offers the tour by itself.
  useEffect(() => {
    if (tourDone !== false || blocked || tourOpen || deepLinked) return;
    const t = window.setTimeout(() => startTour(false), 900);
    return () => window.clearTimeout(t);
  }, [tourDone, blocked, tourOpen, startTour, deepLinked]);

  // Each stop opens its page.
  useEffect(() => {
    if (!tourOpen) return;
    const tab = STEPS[step]?.tab;
    if (tab) setActiveWorkspace(tab);
  }, [tourOpen, step, setActiveWorkspace]);

  // Highlight the control this stop is about.
  useEffect(() => {
    if (!tourOpen || blocked) {
      clearHighlight();
      return;
    }
    const raf = window.requestAnimationFrame(() => highlight(STEPS[step].target));
    return () => {
      window.cancelAnimationFrame(raf);
      clearHighlight();
    };
  }, [tourOpen, blocked, step, activeWorkspace]);

  // Move focus into the tour when the person asked for it, or once they're stepping through.
  useEffect(() => {
    if (tourOpen && !blocked && (userStarted || step > 0)) primaryRef.current?.focus();
  }, [tourOpen, blocked, userStarted, step]);

  // Tips wait a moment so they don't flash while someone hops between pages.
  useEffect(() => {
    setTipReady(false);
    const t = window.setTimeout(() => setTipReady(true), 700);
    return () => window.clearTimeout(t);
  }, [activeWorkspace]);

  const markTipsSeen = (tabs: ActiveWorkspace[]) => {
    setTipsSeen((prev) => {
      const next = new Set(prev ?? []);
      tabs.forEach((t) => next.add(t));
      writeTipsSeen(next);
      return next;
    });
  };

  const finishTour = () => {
    // Pages the tour already explained don't need a tip later.
    const covered = STEPS.slice(0, step + 1)
      .map((s) => s.tab)
      .filter((t): t is ActiveWorkspace => t !== null);
    markTipsSeen([...covered, activeWorkspace]);
    writeTourDone();
    setTourDone(true);
    closeTour();
  };

  const showTour = tourOpen && !blocked;
  const tip = TIPS[activeWorkspace];
  const showTip =
    !tourOpen && !blocked && (tourDone === true || deepLinked) && tipReady && tipsSeen !== null && !tipsSeen.has(activeWorkspace);

  // Esc ends the tour or dismisses the tip.
  useEffect(() => {
    if (!showTour && !showTip) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showTour) finishTour();
      else markTipsSeen([activeWorkspace]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (showTour) {
    const s = STEPS[step];
    const last = step === STEPS.length - 1;
    return (
      <LensCard
        mood={s.mood}
        labelId={tourLabel}
        onClose={finishTour}
        closeLabel="End tour"
        heading={
          <>
            <p className="text-caption tabular-nums text-muted">
              {step + 1} of {STEPS.length}
            </p>
            <h2 id={tourLabel} className="mt-0.5 text-[15px] font-semibold leading-snug text-ink">
              {s.title(brand)}
            </h2>
          </>
        }
        footer={
          <>
            {step === 0 ? (
              <button type="button" onClick={finishTour} className={quietBtn}>
                Not now
              </button>
            ) : (
              <button type="button" onClick={() => setStep(step - 1)} className={quietBtn}>
                Back
              </button>
            )}
            <button
              ref={primaryRef}
              type="button"
              onClick={() => (last ? finishTour() : setStep(step + 1))}
              className={primaryBtn}
            >
              {step === 0 ? "Show me around" : last ? "Start exploring" : "Next"}
            </button>
          </>
        }
      >
        {s.body(brand)}
      </LensCard>
    );
  }

  if (showTip && tip) {
    return (
      <LensCard
        mood={tip.mood}
        labelId={tipLabel}
        onClose={() => markTipsSeen([activeWorkspace])}
        closeLabel="Dismiss tip"
        heading={
          <>
            <p className="text-caption text-muted">Tip from Lens</p>
            <h2 id={tipLabel} className="mt-0.5 text-[15px] font-semibold leading-snug text-ink">
              {TAB_NAMES[activeWorkspace]}
            </h2>
          </>
        }
        footer={
          <>
            <button type="button" onClick={() => startTour(true)} className={quietBtn}>
              Take the tour
            </button>
            <button type="button" onClick={() => markTipsSeen([activeWorkspace])} className={primaryBtn}>
              Got it
            </button>
          </>
        }
      >
        {tip.body}
      </LensCard>
    );
  }

  return null;
}
