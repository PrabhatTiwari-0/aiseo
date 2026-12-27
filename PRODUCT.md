# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: any small business owner who wants AI assistants to recommend them. That includes SaaS founders, shops, local services and consultants. They are usually not technical and not SEO specialists. Their job is: "find out whether ChatGPT, Perplexity and Gemini can read my site and recommend me, then fix what stops them."

Secondary: GEO/SEO agencies auditing many client sites (Agency plan).

Open decision: the pricing page still labels plans "Solo founders & SaaS". It should be aligned with the broader small-business audience, and changing that copy needs the owner's approval.

## Product Purpose

OpticGEO shows whether AI search engines can read a website and whether they recommend it to buyers. It then hands over paste-ready fixes and re-checks them on the live site. Success means a business owner sees their score move and starts appearing in AI answers.

## Positioning

The full loop, with both halves equally important:

1. **See what AI actually says.** Read the real ChatGPT, Perplexity and Gemini answers about you and your competitors, with sources. Each question is asked 3 times, so the result is not a vague index.
2. **See why, fix it, and prove it.** Five readiness checks explain why AI can or can't use your site. Each fix (llms.txt, structured data, robots.txt, answer-ready copy) comes ready to paste, and is verified live after you ship it.

Competitors such as Hostinger's AI tools and Semrush report scores. OpticGEO shows the answers and closes the loop.

## Operating Context

- **Marketing site** (`frontend/src/app/page.tsx`, `/pricing`, `/why-geo`): a free "X-ray my site" readiness check with no signup, plus an example report.
- **Workspace** (`/workspace`): Overview, AI answers, Trends, Site audit, Action plan, Outreach and Settings. It is used on desktop and phone.
- **Lens**, the magnifying-glass mascot, guides first-time users (tour plus page tips).
- **Exports:** PDF and Markdown reports, and shareable scorecards (`/r/<id>`).

## Capabilities and Constraints

- **Stack:**
  - Next.js 15 + Tailwind 3 frontend.
  - React Three Fiber, drei and GSAP are already in use for the 3D scenes.
  - FastAPI backend.
- **Scoring:**
  - Readiness weights: crawlers 20, rendering 25, schema 20, llms.txt 5, content 30.
  - Overall = 0.45 × readiness + 0.55 × visibility.
- **Simulated answers:** when no engine key is configured, answers are simulated. They must always be labelled as simulated and excluded from the Overall score and from Outreach. This is the owner's rule.
- **Plans:** Free, Starter, Growth, Agency. Do not change pricing or factual copy without owner approval.
- **Budget:** limited, so the product must work well on the free Gemini tier.

## Brand Commitments

- **Name:** OpticGEO.
- **Mascot:** Lens, a magnifying glass with one big eye. It is the recurring brand object.
- **Voice:** plain language for non-experts, sentence case (not Title Case), honest about what is measured versus simulated.

## Evidence on Hand

- **Pre-launch: no customers, testimonials, logos or case studies.** None may be invented.
- **Proof comes from the product itself:**
  - the live free check on any URL;
  - the example report for the fictional "Kova CRM" (always labelled as an example);
  - the product's real data behaviour (repeat asks, sources).

## Product Principles

1. Show the real thing: real AI answers, a real check of your own site, before asking for anything.
2. Never overstate: label simulated and example data, and make no invented proof.
3. Every finding ends in an action: a fix to paste and a way to verify it.
4. Plain words over jargon: a small business owner should understand every screen.

## Accessibility & Inclusion

- WCAG 2.2 AA. axe-core runs in CI across the marketing pages and the workspace (desktop, phone, dark).
- Respect `prefers-reduced-motion`.
- The 3D scenes need text fallbacks and must never block scrolling on touch screens.
