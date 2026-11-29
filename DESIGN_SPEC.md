# Design & Engineering Specification: Quiet Intelligence

**Saved Reference for AISEO Frontend & Product Redesign**

---

## 1. Philosophy & Creative Direction

**Primary design philosophy: Quiet Intelligence.**

Reference bar: Linear's restraint, Stripe's clarity, Raycast's technical sophistication, Vercel's precision — without copying their layouts.

The website and application must feel:
- Premium and sophisticated
- Minimal but not empty
- Modern without looking experimental
- Intelligent without relying on generic AI visuals
- Professional and trustworthy
- Polished in small details
- Easy to understand and use

---

## 2. Colour System

### Light Theme (Primary Editorial & Marketing Surface)
- Main background: `#F7F7F4`
- Primary surface: `#FFFFFF`
- Secondary surface: `#F0F0EC`
- Primary text: `#171916`
- Secondary text: `#686D68`
- Muted text: `#929790`
- Borders: `#E6E7E1`
- Primary accent: `#687B69`
- Accent hover: `#536653`
- Success: `#28845A`
- Warning: `#B77A32`
- Error: `#C34D4D`

### Dark Theme (Optional / Workspace Mode)
- Main background: `#111310`
- Primary surface: `#191C18`
- Secondary surface: `#20241F`
- Primary text: `#F3F4EF`
- Secondary text: `#A4AAA1`
- Borders: `#30352E`
- Primary accent: `#91A68D`

---

## 3. Typography, Spacing, & Radius

- **Font Families (max 2):** `Geist Sans` for primary UI/editorial copy; `Geist Mono` for technical metadata, identifiers, URLs, scores, and code.
- **Scale:** Display `56–72px` desktop; Section `32–44px`; Card `18–22px`; Body `15–17px`; Secondary `13–14px`; Small metadata `11–12px`.
- **Spacing Scale:** `4, 8, 12, 16, 24, 32, 48, 64, 96, 128px`.
- **Corner Radii:** Small controls `6px`; Buttons/Inputs `8px`; Standard surfaces `10px`; Large product panels `14px`.
- **Borders:** Subtle `1px` borders; shadows only for meaningful depth.

---

## 4. Anti-AI-Slop Rules

Do NOT use:
- Generic AI landing templates, purple/blue default gradients, or glowy borders
- Identical 3-column feature grids or putting every element inside a card
- Meaningless decorative icons, floating circles/blobs, or fake testimonials/metrics
- Glassmorphism everywhere, excessive rounded pills, or continuous floating animations
- Generic headings like "Unlock the power of AI"

---

## 5. Required Structure & Architecture

### Marketing Website (`/`) — Separate Design Surface from Dashboard
1. **Navigation:** Compact bar (Logo/Name, Product, Features, Pricing, Docs/Resources, Sign in / Workspace link, Primary CTA) with mobile drawer.
2. **Hero:** Eyebrow, distinctive headline, concise supporting description, Primary CTA, Secondary CTA, and a realistic preview of the actual AISEO application.
3. **Workflow / Credibility:** Real product workflow demonstration (no fabricated customer logos/testimonials).
4. **Problem & Solution:** Concrete comparison between traditional SEO / blind AI search vs. AISEO GEO auditing & citation seeding.
5. **How It Works:** User action → System action → Result (using actual capabilities).
6. **Core Capabilities:** Varied compositions (large showcase, split-screen, workflow previews, compact supporting blocks).
7. **Interactive Product Demonstration:** Functional demo cleanly labeled as Demo Simulation vs. live API scan.
8. **Pricing:** Honest tier structure aligned with [PRD.md](file:///Users/prabhat/projects/aiseo/PRD.md) (Free Scanner, Starter, Growth, Agency) or clear billing toggle, without fabricated claims.
9. **FAQ:** Accessible accordion answering real GEO/technical objections.
10. **Final CTA & Footer:** Organized links (Product, Resources, Company, Legal).

### Application Dashboard (`/workspace` or `/app`)
- Same **Quiet Intelligence** token system (CSS variables supporting Light `#F7F7F4` + Dark `#111310` toggle), preserving all existing FastAPI endpoints, SSE streaming, 3D Constellation, 5-Layer Site X-Ray, Outreach CRM, Trends, Fix Studio, and PDF/Markdown exports.
- Clean Sidebar, clear workspace titles, readable AI responses, keyboard-accessible forms, and purposeful motion (`150–250ms`, `prefers-reduced-motion`).

---

## 6. Execution Phases
1. **Phase 1:** Audit (architecture, pages, components, design problems, preserved features, redesign plan)
2. **Phase 2:** Design system (CSS variables, typography, spacing, radii, UI primitives)
3. **Phase 3:** Marketing Homepage (`/`)
4. **Phase 4:** Application Dashboard (`/workspace`)
5. **Phase 5:** Interactions, responsive polish (375px–1440px+), loading/empty states
6. **Phase 6:** Quality assurance (`tsc`, ESLint, `next build`, `pytest`)
7. **Phase 7:** Browser visual review across desktop, tablet, and mobile
