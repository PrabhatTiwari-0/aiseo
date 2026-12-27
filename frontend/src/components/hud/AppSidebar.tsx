"use client";

import {
  CheckSquare,
  ChevronDown,
  Compass,
  FileSearch,
  Globe2,
  LogOut,
  MessageSquareText,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Settings,
  Sparkles,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { LogoMark } from "@/components/brand/LogoMark";
import { EngineLogo } from "@/components/hud/ui/EngineLogo";
import { SiteIcon } from "@/components/hud/ui/SiteIcon";
import { EXAMPLE_SCAN_ID, fetchSandbox, fetchScanWithGraph } from "@/lib/api";
import { getEngineDisplayState } from "@/lib/layers";
import { useAiseoStore, type ActiveWorkspace } from "@/store/useAiseoStore";

const SIDEBAR_STORAGE_KEY = "aiseo-sidebar-collapsed";

const MONITOR_NAV: Array<{ id: ActiveWorkspace; label: string; icon: typeof Compass }> = [
  { id: "overview", label: "Overview", icon: Compass },
  { id: "constellation", label: "AI answers", icon: MessageSquareText },
  { id: "trends", label: "Trends", icon: TrendingUp },
];

const IMPROVE_NAV: Array<{ id: ActiveWorkspace; label: string; icon: typeof Compass }> = [
  { id: "xray", label: "Site audit", icon: FileSearch },
  { id: "fixes", label: "Action plan", icon: CheckSquare },
  { id: "outreach", label: "Outreach", icon: Send },
];

const MOBILE_PRIMARY_NAV: Array<{ id: ActiveWorkspace; label: string; icon: typeof Compass }> = [
  { id: "overview", label: "Overview", icon: Compass },
  { id: "constellation", label: "Answers", icon: MessageSquareText },
  { id: "xray", label: "Audit", icon: FileSearch },
  { id: "fixes", label: "Plan", icon: CheckSquare },
];

function formatScanDate(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

function cleanHost(url?: string) {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

export function AppSidebar() {
  const report = useAiseoStore((s) => s.report);
  const history = useAiseoStore((s) => s.history);
  const health = useAiseoStore((s) => s.health);
  const user = useAiseoStore((s) => s.user);
  const activeWorkspace = useAiseoStore((s) => s.activeWorkspace);
  const liveScanOpen = useAiseoStore((s) => s.liveScanOpen);
  const isScanning = useAiseoStore((s) => s.isScanning);
  const closeLiveScan = useAiseoStore((s) => s.closeLiveScan);
  const setActiveWorkspace = useAiseoStore((s) => s.setActiveWorkspace);
  const setReportAndGraph = useAiseoStore((s) => s.setReportAndGraph);
  const setScanModalOpen = useAiseoStore((s) => s.setScanModalOpen);
  const router = useRouter();
  // Sign-in is a full page; come back to this exact workspace view afterwards.
  const goToSignIn = () =>
    router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  const setAuthSession = useAiseoStore((s) => s.setAuthSession);
  const setUpgradeModal = useAiseoStore((s) => s.setUpgradeModal);

  const [collapsed, setCollapsed] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!switcherOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSwitcherOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onEsc);
    };
  }, [switcherOpen]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "1") setCollapsed(true);
    } catch {
      // ignore storage failure
    }
  }, []);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage failure
      }
      return next;
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "[" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        toggleCollapse();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openTab = (id: ActiveWorkspace) => {
    if (liveScanOpen) {
      if (isScanning) return;
      closeLiveScan();
    }
    setActiveWorkspace(id);
    setMoreOpen(false);
  };

  const openFixesCount = useMemo(() => {
    if (!report) return 0;
    const comps = report.technical_audit.score_breakdown ?? [];
    if (comps.length > 0) {
      return comps.filter((c) => c.earned < c.max_points).length;
    }
    return report.technical_audit.findings.filter((f) => f.severity !== "pass").length;
  }, [report]);

  const unpitchedOutreachCount = useMemo(() => {
    if (!report || report.visibility.visibility_score === null || report.visibility.mode === "demo") {
      return 0;
    }
    const brandHost = cleanHost(report.url).toLowerCase();
    const urls = new Set<string>();
    for (const src of report.visibility.top_citation_urls) {
      if (src.domain.replace(/^www\./i, "").toLowerCase() !== brandHost) urls.add(src.url);
    }
    return urls.size;
  }, [report]);

  const engineRows = useMemo(() => {
    const probes = report?.visibility.prompt_results ?? [];
    const planTier = user?.plan_tier ?? "free";
    const engines: Array<{ id: "gemini" | "perplexity" | "openai"; label: string; configured: boolean }> = [
      { id: "gemini", label: "Gemini", configured: Boolean(health?.gemini_configured) },
      { id: "perplexity", label: "Perplexity", configured: Boolean(health?.perplexity_configured) },
      { id: "openai", label: "ChatGPT", configured: Boolean(health?.openai_configured) },
    ];
    return engines.map((e) => {
      const usedDemo = probes.some((p) => p.engine === e.id && p.mode === "demo");
      const info = getEngineDisplayState({
        engine: e.id,
        planTier,
        serverConfigured: e.configured,
        usedDemo,
      });
      return { ...e, status: info.state, statusLabel: info.label };
    });
  }, [health, report, user?.plan_tier]);

  const brandScans = useMemo(() => {
    if (!report) return history;
    return history.filter((h) => h.brand_name.toLowerCase() === report.brand_name.toLowerCase());
  }, [history, report]);

  const otherBrands = useMemo(() => {
    if (!report) return [];
    const seen = new Set<string>([report.brand_name.toLowerCase()]);
    return history.filter((h) => {
      const key = h.brand_name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [history, report]);

  const loadScan = async (scanId: string) => {
    const data = scanId === EXAMPLE_SCAN_ID ? await fetchSandbox() : await fetchScanWithGraph(scanId);
    setReportAndGraph(data.report, data.graph);
    setSwitcherOpen(false);
  };

  const domain = cleanHost(report?.url);

  const answersCount = report?.visibility.prompt_results.length ?? 0;

  const renderNavGroup = (heading: string, items: typeof MONITOR_NAV) => (
    <div className="space-y-1">
      {!collapsed && (
        <div className="px-2.5 pb-1 text-caption text-muted">{heading}</div>
      )}
      {items.map(({ id, label, icon: Icon }) => {
        const active = !liveScanOpen && activeWorkspace === id;
        const badge =
          id === "constellation" && answersCount > 0
            ? answersCount
            : id === "xray" && openFixesCount > 0
              ? openFixesCount
              : id === "outreach" && unpitchedOutreachCount > 0
                ? unpitchedOutreachCount
                : null;
        return (
          <button
            key={id}
            type="button"
            disabled={liveScanOpen && isScanning}
            onClick={() => openTab(id)}
            data-lens={`nav-${id}`}
            title={collapsed ? label : undefined}
            aria-current={active ? "page" : undefined}
            className={`flex h-9 w-full items-center rounded-control px-2.5 text-body transition-colors disabled:opacity-45 ${
              collapsed ? "justify-center" : "justify-between"
            } ${
              active
                ? "bg-neutral-subtle font-medium text-ink shadow-[inset_2px_0_0_var(--accent)]"
                : "text-ink-2 hover:bg-neutral-subtle/60 hover:text-ink"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className={`h-5 w-5 shrink-0 ${active ? "text-accent-ink" : "text-muted"}`} aria-hidden />
              {!collapsed && <span className="truncate">{label}</span>}
            </span>
            {!collapsed && badge !== null && (
              <span className="rounded-control bg-neutral-subtle px-1.5 py-0.5 text-caption tabular-nums text-ink-2">
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      <aside
        aria-label="Workspace navigation"
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-150 md:flex ${
          collapsed ? "w-[56px]" : "w-[232px]"
        }`}
      >
        {/* Top brand / project switcher */}
        <div
          ref={switcherRef}
          className="relative flex h-12 shrink-0 items-center justify-between gap-1 border-b border-line px-2.5"
        >
          {report ? (
            <button
              type="button"
              onClick={() => setSwitcherOpen((v) => !v)}
              title={collapsed ? `${report.brand_name} (${domain})` : "Switch brand or scan"}
              className={`flex min-h-[32px] min-w-0 flex-1 items-center gap-2 rounded-control px-1.5 py-1 text-left hover:bg-neutral-subtle ${
                collapsed ? "justify-center" : ""
              }`}
            >
              <SiteIcon domain={domain || report.brand_name} size={18} />
              {!collapsed && (
                <>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-body-sm font-semibold text-ink">
                      {report.brand_name}
                    </div>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                </>
              )}
            </button>
          ) : (
            <Link
              href="/"
              className="flex min-h-[32px] items-center gap-2 px-1.5 text-body-sm font-semibold text-ink"
            >
              <LogoMark size={24} />
              {!collapsed && <span>Optic<span className="text-accent">GEO</span></span>}
            </Link>
          )}

          {!collapsed && (
            <button
              type="button"
              onClick={toggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar ([)"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-neutral-subtle hover:text-ink"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden />
            </button>
          )}

          {switcherOpen && report && (
            <div
              onMouseLeave={() => setSwitcherOpen(false)}
              className="absolute left-2 top-11 z-40 w-[264px] rounded-card border border-line bg-surface p-2 shadow-quiet-lg"
            >
              <div className="px-2 py-1 text-caption text-muted">
                Scan history · {report.brand_name}
              </div>
              <div className="max-h-48 space-y-0.5 overflow-y-auto">
                {brandScans.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void loadScan(s.id)}
                    className={`flex min-h-[32px] w-full items-center justify-between gap-2 rounded-control px-2 py-1.5 text-left text-body-sm hover:bg-neutral-subtle ${
                      s.id === report.id ? "bg-neutral-subtle font-medium text-ink" : "text-ink-2"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {s.mode === "demo" && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-warning"
                          title="Simulated visibility"
                        />
                      )}
                      <span className="truncate">{formatScanDate(s.created_at)}</span>
                    </span>
                    <span className="font-mono text-caption tabular-nums text-ink">
                      {s.overall_score}
                    </span>
                  </button>
                ))}
              </div>

              {otherBrands.length > 0 && (
                <>
                  <div className="mt-2 border-t border-line px-2 pb-1 pt-2 text-caption text-muted">
                    Other brands
                  </div>
                  <div className="max-h-36 space-y-0.5 overflow-y-auto">
                    {otherBrands.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => void loadScan(b.id)}
                        className="flex min-h-[32px] w-full items-center justify-between gap-2 rounded-control px-2 py-1.5 text-left text-body-sm text-ink-2 hover:bg-neutral-subtle hover:text-ink"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <SiteIcon domain={cleanHost(b.url)} size={14} />
                          <span className="truncate">{b.brand_name}</span>
                        </span>
                        <span className="font-mono text-caption tabular-nums text-muted">
                          {b.overall_score}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              <div className="mt-2 border-t border-line pt-1.5">
                <button
                  type="button"
                  onClick={() => void loadScan(EXAMPLE_SCAN_ID)}
                  className="flex min-h-[32px] w-full items-center justify-between rounded-control px-2 py-1 text-left text-body-sm text-accent-ink hover:bg-neutral-subtle"
                >
                  <span>Load example report</span>
                  <span className="text-caption text-muted">Kova</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Navigation groups */}
        <nav className="flex-1 space-y-5 overflow-y-auto p-2.5" aria-label="Primary workspace navigation">
          {collapsed && (
            <button
              type="button"
              onClick={toggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar ([)"
              className="flex h-9 w-full items-center justify-center rounded-control text-muted hover:bg-neutral-subtle hover:text-ink"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden />
            </button>
          )}
          {user && <Link href="/workspace/sites" aria-label="Websites" title="Websites" className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-ink hover:bg-neutral-subtle"><Globe2 className="h-4 w-4 shrink-0" />{!collapsed && "Websites"}</Link>}
          {renderNavGroup("Monitor", MONITOR_NAV)}
          {renderNavGroup("Improve", IMPROVE_NAV)}
        </nav>

        {/* Bottom Engines + Account */}
        <div className="space-y-3 border-t border-line p-2.5">
          <div className="space-y-1">
            {!collapsed && <div className="px-2 text-caption text-muted">Engines</div>}
            {engineRows.map((eng) => (
              <Link
                key={eng.id}
                href="/workspace/settings#engines"
                // Expanded: the visible name and status are the accessible name (plus a hidden hint).
                aria-label={collapsed ? `${eng.label}: ${eng.statusLabel}, configure in Settings` : undefined}
                title={`${eng.label}: ${eng.statusLabel} (configure in Settings)`}
                className={`flex min-h-[32px] w-full items-center rounded-control px-2 text-body-sm text-ink-2 transition-colors hover:bg-neutral-subtle hover:text-ink ${
                  collapsed ? "justify-center" : "justify-between"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <EngineLogo engine={eng.id} size={16} />
                  {!collapsed && <span className="truncate">{eng.label}</span>}
                </span>
                {!collapsed && (
                  <span className="flex items-center gap-1.5 text-caption">
                    <span
                      aria-hidden
                      className={`h-2 w-2 rounded-full ${
                        eng.status === "connected" || eng.status === "session"
                          ? "bg-success"
                          : eng.status === "simulated"
                            ? "bg-warning"
                            : "border border-line bg-canvas"
                      }`}
                    />
                    <span className="text-ink-2">{eng.statusLabel}</span>
                    <span className="sr-only">, configure in Settings</span>
                  </span>
                )}
              </Link>
            ))}
          </div>

          <div className="border-t border-line pt-2">
            {user ? (
              <div>
              {/* Account row; the usage meter sits on its own line below it. */}
              <div className={`flex items-center gap-1.5 ${collapsed ? "justify-center" : "justify-between"}`}>
                <button
                  type="button"
                  onClick={() => setUpgradeModal({ open: true })}
                  title={`${user.email} (${user.plan_tier})`}
                  className="flex min-h-[32px] min-w-0 flex-1 items-center gap-2 rounded-control px-2 text-left hover:bg-neutral-subtle"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-subtle text-caption font-semibold text-ink">
                    {(user.name || user.email)[0]?.toUpperCase() ?? "U"}
                  </span>
                  {!collapsed && (
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body-sm font-medium text-ink">
                        {user.name || user.email}
                      </span>
                      <span className="flex items-center gap-1 text-caption text-muted">
                        <Sparkles className="h-3 w-3 text-accent-ink" aria-hidden />
                        <span className="capitalize">{user.plan_tier}</span>
                      </span>
                    </span>
                  )}
                </button>
                {!collapsed && (
                  <div className="flex items-center gap-0.5">
                    <Link
                      href="/workspace/settings"
                      aria-label="Workspace settings"
                      title="Settings"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-neutral-subtle hover:text-ink"
                    >
                      <Settings className="h-4 w-4" aria-hidden />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setAuthSession(null, null)}
                      aria-label="Sign out"
                      title="Sign out"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-neutral-subtle hover:text-ink"
                    >
                      <LogOut className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                )}
              </div>
                {!collapsed && user.monthly_scan_quota > 0 && (
                  <div className="mt-2 px-2">
                    <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums text-muted">
                      <span>Monthly scans</span>
                      <span>
                        {user.scans_used_this_month} of {user.monthly_scan_quota}
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-subtle">
                      <div
                        className={`h-full rounded-full transition-[width,background-color] ${
                          user.scans_used_this_month / user.monthly_scan_quota >= 0.8
                            ? "bg-warning"
                            : "bg-accent-solid"
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((user.scans_used_this_month / user.monthly_scan_quota) * 100),
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className={`flex items-center gap-1.5 ${collapsed ? "justify-center" : "justify-between"}`}>
                <button
                  type="button"
                  onClick={goToSignIn}
                  title="Sign in"
                  className={`flex min-h-[36px] flex-1 items-center gap-2 rounded-control px-2.5 text-body-sm font-medium text-ink-2 hover:bg-neutral-subtle hover:text-ink ${
                    collapsed ? "justify-center" : ""
                  }`}
                >
                  <User className="h-4 w-4 shrink-0" aria-hidden />
                  {!collapsed && <span>Sign in</span>}
                </button>
                {!collapsed && (
                  <Link
                    href="/workspace/settings"
                    aria-label="Workspace settings"
                    title="Settings"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-muted hover:bg-neutral-subtle hover:text-ink"
                  >
                    <Settings className="h-4 w-4" aria-hidden />
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Phone bottom tab bar (<768px) */}
      <nav
        aria-label="Mobile workspace tabs"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface md:hidden"
      >
        {MOBILE_PRIMARY_NAV.map(({ id, label, icon: Icon }) => {
          const active = !liveScanOpen && activeWorkspace === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => openTab(id)}
              data-lens={`nav-${id}`}
              disabled={liveScanOpen && isScanning}
              className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-caption ${
                active ? "font-semibold text-accent-ink" : "text-ink-2"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              <span>{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-caption ${
            activeWorkspace === "outreach" || activeWorkspace === "trends"
              ? "font-semibold text-accent-ink"
              : "text-ink-2"
          }`}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden />
          <span>More</span>
        </button>
      </nav>

      {/* Phone "More" sheet */}
      {moreOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-50 flex flex-col justify-end md:hidden">
            <div className="fixed inset-0 bg-black/35" onClick={() => setMoreOpen(false)} aria-hidden />
            <div className="relative z-10 space-y-4 rounded-t-card border-t border-line bg-surface p-4 shadow-quiet-lg">
              <div className="flex items-center justify-between">
                <span className="text-title-sm text-ink">More</span>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-btn border border-line text-ink-2"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {user && <Link href="/workspace/sites" aria-label="Websites" title="Websites" className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-ink hover:bg-neutral-subtle"><Globe2 className="h-4 w-4 shrink-0" />Websites</Link>}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => openTab("outreach")}
                  className="flex min-h-[44px] items-center gap-2 rounded-btn border border-line bg-canvas px-3 text-body-sm font-medium text-ink"
                >
                  <Send className="h-4 w-4 text-accent-ink" />
                  <span>Outreach</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTab("trends")}
                  className="flex min-h-[44px] items-center gap-2 rounded-btn border border-line bg-canvas px-3 text-body-sm font-medium text-ink"
                >
                  <TrendingUp className="h-4 w-4 text-accent-ink" />
                  <span>Trends</span>
                </button>
              </div>

              <div className="space-y-1.5 border-t border-line pt-3">
                <div className="text-caption text-muted">Engines</div>
                <div className="grid grid-cols-3 gap-2">
                  {engineRows.map((eng) => (
                    <Link
                      key={eng.id}
                      href="/workspace/settings#engines"
                      onClick={() => setMoreOpen(false)}
                      className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-btn border border-line bg-canvas px-2 text-caption text-ink"
                    >
                      <EngineLogo engine={eng.id} size={14} />
                      <span>{eng.label}</span>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="border-t border-line pt-3">
                {user ? (
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        setUpgradeModal({ open: true });
                      }}
                      className="min-h-[40px] text-left text-body-sm font-medium text-ink"
                    >
                      {user.email} · {user.plan_tier}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthSession(null, null);
                        setMoreOpen(false);
                      }}
                      className="min-h-[40px] rounded-btn border border-line px-3 text-body-sm text-ink-2"
                    >
                      Sign out
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      goToSignIn();
                    }}
                    className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-btn border border-line bg-canvas text-body-sm font-medium text-ink"
                  >
                    <User className="h-4 w-4" />
                    <span>Sign in</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
