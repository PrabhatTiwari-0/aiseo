"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Container } from "@/components/layout/Container";
import { ButtonLink } from "@/components/ui/Button";

const NAV_LINKS = [
  { href: "#problem", label: "Why GEO" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#capabilities", label: "Capabilities" },
  { href: "#demo", label: "Interactive Demo" },
  { href: "#pricing", label: "Pricing" },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur-md">
      <Container className="flex h-14 items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5 focus-visible:outline-none">
            <span className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-line bg-surface font-mono text-xs font-semibold text-accent shadow-quiet">
              A
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-ink">AISEO</span>
          </Link>

          <nav className="hidden items-center gap-6 md:flex" aria-label="Primary navigation">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[13px] font-medium text-ink-2 transition-colors duration-150 hover:text-ink"
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          <ButtonLink href="/workspace" variant="ghost" size="sm">
            Open Workspace
          </ButtonLink>
          <ButtonLink href="#demo" variant="primary" size="sm">
            Run Free Audit
          </ButtonLink>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-line bg-surface text-ink md:hidden"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </Container>

      {mobileOpen && (
        <div className="border-t border-line bg-surface px-5 py-4 md:hidden">
          <nav className="flex flex-col gap-3" aria-label="Mobile navigation">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="py-1 text-[15px] font-medium text-ink-2 hover:text-ink"
              >
                {link.label}
              </a>
            ))}
            <div className="mt-2 flex flex-col gap-2 border-t border-line pt-3">
              <ButtonLink href="/workspace" variant="secondary" size="md">
                Open Workspace
              </ButtonLink>
              <ButtonLink href="#demo" variant="primary" size="md" onClick={() => setMobileOpen(false)}>
                Run Free Audit
              </ButtonLink>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
