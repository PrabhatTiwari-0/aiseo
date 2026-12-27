import { supportEmail } from "@/lib/site";
import Link from "next/link";

import { BrandWordmark } from "@/components/brand/LogoMark";
import { Container } from "@/components/layout/Container";

export function Footer() {
  return (
    <footer className="border-t border-line/60 bg-canvas py-14">
      <Container>
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link href="/" className="inline-flex items-center">
              <BrandWordmark size="sm" />
            </Link>
            <p className="max-w-xs text-[13px] leading-relaxed text-ink-2">
              Inspect a page, fix the markup, and track what connected AI engines say about your business.
            </p>
          </div>

          <div>
            <h2 className="mb-3 text-[11px] uppercase tracking-wider text-muted">
              Product
            </h2>
            <ul className="space-y-2 text-[13px] text-ink-2">
              <li><Link href="/workspace" className="hover:text-ink">Workspace</Link></li>
              <li><Link href="/workspace?scan=kova-sandbox" className="hover:text-ink">Example report</Link></li>
              <li><Link href="/#checks" className="hover:text-ink">Website checks</Link></li>
              <li><Link href="/#how-it-works" className="hover:text-ink">How it works</Link></li>
              <li><Link href="/pricing" className="hover:text-ink">Pricing</Link></li>
            </ul>
          </div>

          <div>
            <h2 className="mb-3 text-[11px] uppercase tracking-wider text-muted">
              Resources
            </h2>
            <ul className="space-y-2 text-[13px] text-ink-2">
              <li><Link href="/why-geo" className="hover:text-ink">Why GEO matters</Link></li>
              <li><Link href="/#faq" className="hover:text-ink">Technical FAQ</Link></li>
              <li><Link href="/workspace?tab=plan" className="hover:text-ink">Action plan &amp; generated fixes</Link></li>
            </ul>
          </div>

          <div>
            <h2 className="mb-3 text-[11px] uppercase tracking-wider text-muted">
              Company
            </h2>
            <ul className="space-y-2 text-[13px] text-ink-2">
              <li><a href={`mailto:${supportEmail}`} className="hover:text-ink">Contact</a></li>
              <li><Link href="/privacy" className="hover:text-ink">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-ink">Terms of Service</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-[12px] text-muted">
          <span>OpticGEO — Built for transparent AI search diagnostics.</span>
        </div>
      </Container>
    </footer>
  );
}
