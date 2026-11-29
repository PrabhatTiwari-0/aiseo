# Product Requirements Document (PRD): AISEO — AI Search Visibility & GEO Platform

**Document Status:** v1.0  
**Last Updated:** 2026-11-26  
**Workspace:** `/Users/prabhat/projects/aiseo`  

---

## 1. Executive Summary & Problem Statement

### 1.1 The Market Shift
Buyers increasingly ask AI answer engines (ChatGPT, Gemini, Perplexity, Google AI Overviews) high-intent purchasing questions such as *"What is the best CRM under $50/month for a 10-person remote team?"* instead of clicking traditional blue links. Brands without clean machine-readable signals, crawlable HTML, and third-party citations are omitted from recommendations—or misrepresented with outdated pricing—losing pipeline without visibility in Google Search Console.

### 1.2 Product Vision
**AISEO** is a Generative Engine Optimization (GEO) and Answer Engine Optimization (AEO) platform that combines:
1. **A "Trojan Horse" Free Audit & Visibility Scanner** (lead-generation and diagnostic wedge).
2. **An Automated Fix Generator** (`/llms.txt`, JSON-LD schemas, `robots.txt` rules, Answer-First Q&A rewrites, and exportable client gap reports).
3. **A Recurring AI Visibility & Citation Tracker** (share-of-voice trends, competitor tracking, hallucination detection, and off-site citation seeding targets).

---

## 2. Target Personas & Jobs-to-be-Done (JTBD)

| Persona | Profile | Core Pain | Job-to-be-Done |
| :--- | :--- | :--- | :--- |
| **P1: Growth / SaaS Founder** *(e.g., Kova CRM)* | B2B SaaS, specialized clinics, legal/financial firms, e-commerce | Invisible in ChatGPT/Gemini/Perplexity answers while competitors get recommended; outdated pricing hallucinations. | *"Show me where AI recommends competitors over us, tell me why, and give me exact fixes to deploy."* |
| **P2: Productized GEO Agency Operator** *(Internal / Early Revenue)* | Technical founder or boutique agency selling 30-Day AI Readiness Sprints + retainers | Manual auditing of `robots.txt`, SSR, schema, and multi-prompt AI testing takes hours per prospect. | *"Generate a branded client gap report and ready-to-deploy technical fixes in under 60 seconds to close a \$1k–\$2.5k sprint."* |
| **P3: SEO / Marketing Team** *(SaaS Expansion)* | In-house marketing teams and traditional SEO agencies | Clients ask about "AI visibility," but existing SEO tools only report keyword rankings and backlinks. | *"Track buyer prompts daily across AI engines, monitor share-of-voice, and identify exact third-party URLs to pitch."* |

---

## 3. Business Model & Monetization Funnel

### 3.1 Go-To-Market Funnel
1. **Top of Funnel — Free AISEO Mini-Scanner ("Trojan Horse"):** Prospect enters domain + brand + 3–5 buyer prompts → receives instant Technical AI-Readiness Score, Live Gemini Visibility & Citation Gap Report, and sample fixes.
2. **Mid Funnel — Fixed-Scope "30-Day AI Readiness Sprint" (\$1,000–\$2,500 one-time):** Agency uses the generated artifacts (`robots.txt`, SSR remediation guidance, JSON-LD, `/llms.txt`, Answer-First page rewrites, and citation outreach list) to fix the client's top money pages.
3. **Recurring Revenue — AI Visibility Monitoring SaaS / Retainer (\$29–\$299+/month):** Automated scheduled tracking of prompts, competitor share-of-voice alerts, pricing accuracy monitoring, and ongoing citation seeding.

### 3.2 SaaS Tier Concept (Phase 2–3)
* **Free / Lead-Gen Tier:** On-demand Technical Audit + 1 live grounded scan (3 prompts) + `.md` summary.
* **Starter (\$49/mo):** 1 brand, up to 15 tracked prompts/week, Gemini + 1 engine, 30-day history, fix generators.
* **Growth (\$149/mo):** 3 brands, 50 tracked prompts/daily, multi-engine (Gemini, OpenAI, Perplexity), citation outreach tracker, PDF white-label reports.
* **Agency (\$299+/mo):** 10+ client workspaces, custom prompt schedules, API access, white-label client portals.

### 3.3 Unit Economics Guardrails
* Grounded web-search API calls cost significantly more than raw token inference.
* **Product guardrails:**
  * Separate **\$0 deterministic technical audits** from paid LLM probes.
  * Enforce bounded concurrency (`MAX_CONCURRENT_PROBES`) and prompt caps (`max_length=10` per scan).
  * Cache identical prompt+domain probes (Phase 2) and offer Demo Simulation Mode for zero-cost onboarding.

---

## 4. Phased Product Roadmap

| Phase | Goal | Key Capabilities | Status |
| :--- | :--- | :--- | :--- |
| **Phase 1: MVP Scanner & Fix Generator** | Validate agency workflow & lead-gen wedge | Technical AI-readiness audit, Gemini Google Search grounded probe, Demo mode, `/llms.txt` & JSON-LD & Answer-First generators, SQLite persistence, Markdown export, Web Dashboard. | **Implemented** in `app/` |
| **Phase 2: Multi-Engine & Scheduled Tracking** | Enable paid monthly retainers & monitoring | Perplexity + OpenAI web-search providers, daily/weekly cron scheduler, multi-run sampling variance smoothing, Citation Outreach CRM list, PDF export, Postgres repository. | Planned |
| **Phase 3: Multi-Tenant SaaS & Integrations** | Self-serve recurring SaaS | Auth/workspaces (RBAC), Stripe billing & prompt quotas, Playwright headless JS-vs-HTML diffing, CMS plugins (Webflow/WordPress/Next.js) for 1-click schema & `/llms.txt` sync. | Future |

---

## 5. Functional Requirements

### 5.1 Phase 1 — Core Capabilities (Implemented)

#### FR-1: Deterministic Technical AI-Readiness Audit (`app/services/auditor.py`)
* **FR-1.1 Crawler Policy Audit:** Parse `robots.txt` using standard `User-agent` precedence and path specificity to evaluate `/` access (`allowed`, `blocked`, `unspecified`) for `OAI-SearchBot`, `GPTBot`, `PerplexityBot`, `ClaudeBot`, `Google-Extended`, and `Bingbot`.
* **FR-1.2 SSR / Raw HTML Check:** Fetch raw HTML without executing JS; flag SPA shells (`__next_data__`, `id="root"`, `id="app"`, `ng-version`) with `< 120` visible words as rendering traps.
* **FR-1.3 Structured Data Validation:** Extract all `<script type="application/ld+json">` blocks (including `@graph` arrays), report found `@type`s, count parse errors, and flag missing `Organization`, `FAQPage`, and `Product/SoftwareApplication`.
* **FR-1.4 `/llms.txt` Inspection:** Check HTTP 200 non-HTML response at domain root, line count, H1 presence, and Markdown link presence.
* **FR-1.5 Answer-First Content Scoring:** Measure word count, H1/H2/H3 counts, question-heading ratio, HTML tables, lists, average paragraph length, and pricing signals; compute a transparent `0–100` `readiness_score` with `critical`/`warning`/`pass` findings.

#### FR-2: Gemini Search-Grounded Visibility Probe (`app/providers/gemini.py`, `app/services/visibility.py`)
* **FR-2.1 Prompt Execution:** Auto-generate 3–4 buyer-intent prompts if omitted, or accept up to 10 custom prompts. Query Gemini with `GoogleSearch` grounding enabled within bounded concurrency (`max_concurrent_probes`).
* **FR-2.2 Structured Extraction:** Parse each grounded response via Gemini JSON schema (`ParsedVisibility`, with deterministic heuristic fallback) for: `brand_mentioned`, `brand_rank`, `sentiment`, `accuracy_notes`, `mentioned_brands`, and `competitors_mentioned`.
* **FR-2.3 Citation Extraction:** Extract grounded URLs and resolve redirect titles into human-readable domains (`CitedSource`).
* **FR-2.4 Aggregation:** Calculate `visibility_score` (0–100 blending 70% mention frequency + 30% rank position bonus), `mention_rate_pct`, `avg_rank`, competitor Share-of-Voice, and top citation domains/URLs.
* **FR-2.5 Offline Demo Fallback:** Provide deterministic `DemoVisibilityProvider` when `GEMINI_API_KEY` is absent and `allow_demo_fallback=true`, clearly badged in the UI and report.

#### FR-3: Automated GEO Fix Generation & Export (`app/services/generators.py`)
* **FR-3.1 `/llms.txt` Generator:** Produce a structured Markdown file with extracted site title/description, detected pricing facts, and internal links.
* **FR-3.2 JSON-LD Generators:** Output valid, copy-pasteable `Organization`, `SoftwareApplication` / `Product`, and `FAQPage` JSON-LD snippets.
* **FR-3.3 `robots.txt` & Answer-First Rewrites:** Output an AI-crawler allow block and 3–4 concrete H2 buyer-question rewrites (Gemini-enriched when an API key is provided).
* **FR-3.4 Gap Report Export:** Export full scan findings, visibility matrix, citation targets, and `/llms.txt` as downloadable Markdown via `GET /api/scans/{id}/report.md`.

#### FR-4: Persistence & Dashboard (`app/repositories/sqlite.py`, `app/api/routes.py`, `app/static/`)
* Store reports in SQLite (`ScanRepository` protocol), list recent scan summaries (`GET /api/scans`), retrieve/delete reports, and present KPIs, Technical Audit, Visibility & Citations, and Copyable Fixes in a tabbed web UI.

---

### 5.2 Phase 2 — Growth & Monitoring Requirements (Planned)

* **FR-5 Multi-Engine Providers:** Implement `OpenAISearchProvider` and `PerplexityProvider` conforming to `VisibilityProvider` (`app/providers/base.py`) with per-engine breakdown and cross-engine consensus score.
* **FR-6 Scheduled Monitoring & Trends:** Add recurring job runner (daily/weekly prompt schedules per brand), time-series aggregation endpoints (`GET /api/brands/{id}/trends`), and multi-run sampling (e.g., 3 runs/prompt to smooth LLM variance).
* **FR-7 Alerting & Hallucination Watch:** Trigger email/Slack webhooks when `mention_rate_pct` drops >15% week-over-week or `accuracy_notes` flags incorrect pricing.
* **FR-8 Citation Outreach Tracker:** Track third-party URLs returned across scans with status (`discovered`, `outreach_sent`, `featured`) so agencies manage off-site citation seeding inside the app.
* **FR-9 Branded PDF Export:** Generate white-label PDF audit decks from `ScanReport` for agency sales calls.

### 5.3 Phase 3 — SaaS Scale Requirements (Future)

* **FR-10 Multi-Tenancy & Auth:** User/organization accounts, API keys, and role-based access control.
* **FR-11 Billing & Quotas:** Subscription tiers enforcing monthly grounded-prompt budgets and seat limits.
* **FR-12 Headless Rendering Diff:** Optional Playwright/browser worker comparing raw HTML text vs. hydrated DOM text to quantify exact JS-rendering losses.

---

## 6. Technical Architecture & Non-Functional Requirements

### 6.1 Current System Architecture
* **Backend:** Python 3.11+, FastAPI (`create_app` with `lifespan`), Pydantic v2 settings/schemas.
* **Layered Structure:**
  * `app/api/` (HTTP transport + `Depends()` injection)
  * `app/services/` (framework-agnostic orchestration & domain logic)
  * `app/providers/` (`VisibilityProvider` protocol for swappable AI engines)
  * `app/repositories/` (`ScanRepository` protocol; SQLite default, Postgres-ready)
  * `app/models/` (domain-split schemas)
  * `app/static/` (decoupled HTML/CSS/ES-module JS frontend)

### 6.2 Non-Functional Requirements
* **Performance & Resilience:** Async concurrent HTTP fetches (`httpx.AsyncClient` with 12s timeout) and semaphore-bounded LLM calls (`max_concurrent_probes=4`). Single-prompt probe failures must be isolated on `PromptProbeResult.error` without failing the entire scan.
* **Security & Privacy:** Optional per-request `gemini_api_key` overrides must **never** be persisted to the database or logs. All UI rendering must HTML-escape external site/LLM strings to prevent XSS.
* **Maintainability & Testing:** Deterministic unit and FastAPI lifecycle tests (`pytest` + `pytest-asyncio`) run offline with mocked network/LLM boundaries.
* **Scalability Path:** Swapping SQLite for PostgreSQL/Supabase requires implementing `ScanRepository`; moving scans to background queues (e.g., Celery/ARQ/Cloud Tasks) requires calling `ScanService.execute_scan()` from a worker.

---

## 7. Success Metrics & KPIs

### 7.1 Business / Funnel KPIs
* **Scanner-to-Lead Conversion:** % of free Mini-Scanner users who download a report or request a sprint audit (target: >= 15%).
* **Sprint Close Rate:** % of Gap Reports delivered that convert to a paid 30-Day AI Readiness Sprint (target: >= 20%).
* **Client Outcomes:** Average client `readiness_score` lift (target: +30 pts within 30 days) and `mention_rate_pct` lift across target buyer prompts over 60–90 days.

### 7.2 Product & Engineering KPIs
* **Scan Completion Latency:** Technical Audit < 5s; Full 4-prompt Gemini Grounded Scan < 20s P95.
* **Probe Reliability:** >= 98% successful structured parse rate (Gemini JSON schema + heuristic fallback).
* **Cost per Scan:** Track grounded search + token cost per 4-prompt scan to maintain >= 75% gross margin on SaaS tiers.

---

## 8. Key Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **LLM Answer Non-Determinism** | Visibility scores fluctuate between runs for identical prompts. | Record `model_used` & timestamp on every scan; add multi-run sampling & rolling 7-day averages in Phase 2. |
| **Grounded Search API Costs** | High-volume daily probing erodes SaaS margins. | Keep Technical Audit deterministic (\$0); bound prompt counts; cache identical queries; gate daily frequency by plan tier. |
| **Over-Indexing on `/llms.txt`** | Clients expect `/llms.txt` alone to fix rankings. | Position `/llms.txt` as 15% of technical readiness alongside SSR HTML, JSON-LD, Answer-First copy, and third-party citation seeding. |
| **Bot-Protected Target Sites** | Sites behind Cloudflare/WAF return HTTP 403 to the auditor. | Surface clear fetch diagnostics (`render_check.fetch_error`), still run Gemini visibility probes, and allow manual HTML/URL paste in Phase 2. |
