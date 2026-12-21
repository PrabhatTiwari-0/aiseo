"use client";

import { ChevronDown, Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { AccountMenu } from "@/components/layout/AccountMenu";
import { Container } from "@/components/layout/Container";
import { BrandWordmark } from "@/components/brand/LogoMark";
import { ButtonLink } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { PLAN_NAME, initialsFor, useSessionUser } from "@/lib/useSessionUser";
import { useAiseoStore } from "@/store/useAiseoStore";

const PRODUCT_MENU = [
  { href: "/workspace?tab=answers", label: "AI answers", desc: "See what AI says about you" },
  { href: "/workspace?tab=audit", label: "Site audit", desc: "Find what blocks AI" },
  { href: "/workspace?tab=plan", label: "Action plan", desc: "Copy-paste fixes" },
  { href: "/workspace?tab=outreach", label: "Outreach", desc: "Get cited" },
  { href: "/workspace?tab=trends", label: "Trends", desc: "Track progress" },
];

const NAV_LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/why-geo", label: "Why GEO" },
  { href: "/pricing", label: "Pricing" },
  { href: "/workspace?scan=kova-sandbox", label: "Example report" },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const session = useSessionUser();
  const setAuthSession = useAiseoStore((s) => s.setAuthSession);
  const productRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!productOpen) return;
    const onDown = (e: MouseEvent) => {
      if (productRef.current && !productRef.current.contains(e.target as Node)) {
        setProductOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProductOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onEsc);
    };
  }, [productOpen]);

  const focusHero = () => {
    setMobileOpen(false);
    const input = document.getElementById("hero-url-input") as HTMLInputElement | null;
    if (input) {
      input.scrollIntoView({ behavior: "smooth", block: "center" });
      window.setTimeout(() => input.focus(), 250);
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-canvas/55 backdrop-blur-xl">
      <Container className="flex h-14 items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center focus-visible:outline-none">
            <BrandWordmark />
          </Link>

          <nav className="hidden items-center gap-6 md:flex" aria-label="Primary navigation">
            <div ref={productRef} className="relative">
              <button
                type="button"
                aria-expanded={productOpen}
                onClick={() => setProductOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 transition-colors duration-150 hover:text-ink"
              >
                <span>Product</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden />
              </button>
              {productOpen && (
                <div
                  onMouseLeave={() => setProductOpen(false)}
                  className="absolute left-0 top-8 z-50 w-64 rounded-[10px] border border-line bg-surface p-1.5 shadow-quiet-lg"
                >
                  {PRODUCT_MENU.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setProductOpen(false)}
                      className="block rounded-[6px] px-3 py-2 transition-colors hover:bg-subtle"
                    >
                      <div className="text-[13px] font-medium text-ink">{item.label}</div>
                      <div className="text-[12px] text-ink-2">{item.desc}</div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {NAV_LINKS.map((link) =>
              link.href.startsWith("/") ? (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-[13px] font-medium text-ink-2 transition-colors duration-150 hover:text-ink"
                >
                  {link.label}
                </Link>
              ) : (
                <a
                  key={link.href}
                  href={link.href}
                  className="text-[13px] font-medium text-ink-2 transition-colors duration-150 hover:text-ink"
                >
                  {link.label}
                </a>
              ),
            )}
          </nav>
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          <ThemeToggle />
          {session.status === "user" ? (
            <>
              <ButtonLink href="/workspace" variant="primary" size="sm">
                Open workspace →
              </ButtonLink>
              <AccountMenu user={session.user} />
            </>
          ) : session.status === "guest" ? (
            <>
              <ButtonLink href="/login" variant="ghost" size="sm">
                Sign in
              </ButtonLink>
              <ButtonLink href="/#top" variant="primary" size="sm" onClick={focusHero}>
                Check my site →
              </ButtonLink>
            </>
          ) : (
            // Signed-in state not known yet: hold the space so nothing jumps or flashes "Sign in".
            <div aria-hidden className="h-8 w-[180px]" />
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
        <ThemeToggle />
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-line/70 text-ink"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
        </div>
      </Container>

      {mobileOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 top-14 z-50 flex flex-col justify-between overflow-y-auto border-t border-line bg-canvas px-5 py-6 md:hidden">
            <nav className="flex flex-col gap-3" aria-label="Mobile navigation">
              <div className="text-[12px] font-medium text-muted">Product</div>
              {PRODUCT_MENU.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-baseline justify-between py-1 text-[15px] font-medium text-ink-2 hover:text-ink"
                >
                  <span>{item.label}</span>
                  <span className="text-[12px] text-muted">{item.desc}</span>
                </Link>
              ))}
              <div className="my-2 border-t border-line" />
              {NAV_LINKS.map((link) =>
                link.href.startsWith("/") ? (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="py-1 text-[15px] font-medium text-ink-2 hover:text-ink"
                  >
                    {link.label}
                  </Link>
                ) : (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="py-1 text-[15px] font-medium text-ink-2 hover:text-ink"
                  >
                    {link.label}
                  </a>
                ),
              )}
            </nav>

            {session.status === "user" ? (
              <div className="mt-6 flex flex-col gap-2 border-t border-line pt-4">
                <div className="mb-2 flex items-center gap-3">
                  <span
                    aria-hidden
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line/80 bg-subtle text-[13px] font-semibold text-ink"
                  >
                    {initialsFor(session.user)}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold text-ink">
                      {session.user.name?.trim() || session.user.email}
                    </div>
                    <div className="text-[12px] text-ink-2">{PLAN_NAME[session.user.plan_tier]} plan</div>
                  </div>
                </div>
                <ButtonLink href="/workspace" variant="primary" size="md" onClick={() => setMobileOpen(false)}>
                  Open workspace →
                </ButtonLink>
                <ButtonLink href="/workspace/settings" variant="secondary" size="md" onClick={() => setMobileOpen(false)}>
                  Settings &amp; plan
                </ButtonLink>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setAuthSession(null, null);
                  }}
                  className="min-h-[44px] text-[14px] font-medium text-ink-2 hover:text-ink"
                >
                  Sign out
                </button>
              </div>
            ) : session.status === "guest" ? (
              <div className="mt-6 flex flex-col gap-2 border-t border-line pt-4">
                <ButtonLink href="/login" variant="secondary" size="md" onClick={() => setMobileOpen(false)}>
                  Sign in
                </ButtonLink>
                <ButtonLink href="/#top" variant="primary" size="md" onClick={focusHero}>
                  Check my site →
                </ButtonLink>
              </div>
            ) : null}
          </div>,
          document.body,
        )}
    </header>
  );
}
