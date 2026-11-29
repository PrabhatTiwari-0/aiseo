# AISEO Improvement & 3D Interactive Development Plan

**Last Updated:** 2026-11-27  
**Backend:** FastAPI + Python 3.14 (`app/`)  
**Target Frontend Upgrade:** Next.js + React Three Fiber (R3F) + Drei + Tailwind CSS + Zustand

---

## 1. Competitive Benchmark (What Leading GEO Platforms Do)

Research across **Profound**, **Peec AI**, **Otterly.AI**, and **Scrunch AI** highlights the gap between basic prompt trackers and high-retention GEO products:

| Capability | Market Leaders (Profound / Peec / Scrunch) | Current AISEO MVP | Planned Improvement |
| :--- | :--- | :--- | :--- |
| **Multi-Engine Coverage** | ChatGPT, Perplexity, Gemini, Copilot, Claude | Gemini Search Grounding + Demo | Add `OpenAISearchProvider` and `PerplexityProvider` behind `VisibilityProvider` |
| **Citation Intelligence** | Deep mapping of which third-party domains (Reddit, G2, listicles) drive answers | Flat list of domains/URLs | Interactive **3D Citation Constellation** graph + Outreach CRM workflow |
| **Technical Audit + Fixes** | Scrunch pairs visibility with site audits | Strong deterministic audit + `/llms.txt` + JSON-LD + Q&A rewrites | Add Playwright rendered-DOM vs raw-HTML diffing + **3D Site X-Ray Stack** |
| **Variance & History** | Daily sampling & share-of-voice trend lines | Single-run snapshot in SQLite | Scheduled cron runner, 3x multi-run sampling, Postgres time-series |
| **Live UX** | Static SaaS tables | Tabbed static HTML/JS dashboard | Streaming SSE scan progress + purposeful 3D WebGL data workspace |

---

## 2. Anti-"AI Slop" 3D Design System

### What We Explicitly Ban
1. **Neon Purple/Cyan Gradient Void:** No pitch-black + magenta/cyan gradients or blinding global bloom.
2. **Decorative Spinning Blobs:** No random floating toruses, particle dust, or astronauts with zero functional meaning.
3. **Motion Soup:** No `useFrame` sine-wave bobbing on every card or erratic camera fly-throughs.
4. **Blurry 3D Vector Text:** All readable UI, metrics, and code remain crisp DOM typography.

### Visual Direction (Tactile Technical Craft — Linear / Vercel / Stripe Ethos)
* **Surface Palette:** Deep obsidian/zinc (`#09090b`, `#111216`, `#181920`) with hairline `1px solid rgba(255,255,255,0.08)` borders.
* **Restrained Semantic Accents:** Emerald (`#10b981`) for visibility/pass, Cobalt (`#3b82f6`) for target brand & active focus, Amber (`#f59e0b`) for warning/citation opportunities, Crimson (`#ef4444`) for critical crawler/SSR blockers.
* **Typography:** `Inter` / `Geist` with `font-variant-numeric: tabular-nums` for scores/ranks, and `JetBrains Mono` for JSON-LD, `/llms.txt`, and `robots.txt`.
* **Performance & Accessibility Guardrails:**
  * Use `InstancedMesh` for large graph node counts (single draw call).
  * Use `@react-three/drei` `<PerformanceMonitor>` to dynamically scale DPR / disable heavy effects below 55 FPS.
  * Respect `prefers-reduced-motion` and provide a one-click **2D Table View** toggle for every 3D view.

---

## 3. Purposeful 3D Interactive Experiences for AISEO

Every 3D scene must encode real product data or drive a workflow:

1. **3D Citation Constellation (Visibility Tab — Core Signature Feature)**
   * **Engine:** React Three Fiber + `d3-force-3d` + `InstancedMesh` + smooth `THREE.MathUtils.damp` camera focus.
   * **Data Mapping:**
     * Center Node = Target Brand (Cobalt); Orbiting Cluster Hubs = Competitors (Zinc/Slate); Outer Nodes = Cited Domains (`g2.com`, `reddit.com`, listicles) sized by citation frequency.
     * Glowing directed edges connect **Prompts → AI Answer → Cited Domains → Recommended Brands**, visually proving *why* a competitor won an answer.
   * **Interaction:** Hover highlights connected citation paths; clicking a node smoothly focuses the camera and opens a crisp HTML slide-over **Citation Inspector Drawer** showing exact URLs, prompts, and outreach actions.

2. **3D Site X-Ray Stack (Technical Audit Tab)**
   * **Data Mapping:** Five physical exploded glass/slate layers representing the AI crawl pipeline:
     1. `robots.txt` Gatekeeper
     2. Raw SSR HTML vs JS Shell
     3. JSON-LD Entity Graph
     4. `/llms.txt` Manifest
     5. Grounded AI Answer
   * **Interaction:** Clicking or scrolling separates/focuses a layer (`critical` layers pulse subtly in Amber/Crimson) and locks the right-hand DOM panel onto the exact code fix and one-click copy snippet.

3. **Interactive Hero Sandbox (Landing / Pre-Scan Experience)**
   * Pre-loaded with the **Kova CRM** interactive 3D dataset so prospects can rotate the Citation Constellation, click a missed prompt, and immediately see the gap before running their own domain scan.

---

## 4. Phased Development Plan

### Milestone 1: Frontend Architecture & Design Foundation
* Initialize `frontend/` with **Next.js (App Router) + TypeScript + Tailwind CSS + Zustand**.
* Install 3D stack: `three`, `@types/three`, `@react-three/fiber`, `@react-three/drei`, `d3-force-3d`, `lucide-react`.
* Connect to existing FastAPI backend (`app/api/routes.py`) with typed OpenAPI client and CORS middleware in `app/main.py`.
* Implement Obsidian design tokens, `Cmd+K` Command Bar (quick-switch scans, trigger new scan, jump tabs), and responsive split HUD layout.

### Milestone 2: Purposeful 3D Scenes & Streaming Scan Pipeline
* **Backend (`app/api/routes.py`, `app/services/scan_service.py`):**
  * Add `POST /api/scan/stream` (Server-Sent Events) emitting step events: `audit_started`, `robots_checked`, `html_analyzed`, `prompt_probed`, `fixes_generated`, `scan_complete`.
  * Add `CitationEdge` graph payload helper on `VisibilityResult` (or computed endpoint `GET /api/scans/{id}/graph`) returning typed `nodes` and `links` for `d3-force-3d`.
* **Frontend:**
  * Build `<CitationConstellation />` with live SSE node materialization (nodes appear in 3D space as Gemini probes finish!).
  * Build `<SiteXRayStack />` interactive 5-layer technical inspector + `<PerformanceMonitor>` + `2D/3D` mode toggle.

### Milestone 3: Multi-Engine GEO Parity (Beating Basic Trackers)
* **Backend (`app/providers/`):**
  * Implement `PerplexityProvider` (Sonar with citations) and `OpenAISearchProvider` (Responses API web search) implementing `VisibilityProvider`.
  * Update `ScanService` to run selected engines in parallel and compute cross-engine consensus visibility score.
* **Headless Rendering Diff (`app/services/auditor.py`):**
  * Add optional Playwright check comparing raw HTTP word count vs hydrated Chromium DOM word count to quantify exact content invisible to non-JS AI bots.

### Milestone 4: Agency Workflow, Trends & Margin Protection
* **Prompt Caching & Multi-Run Sampling:** Cache identical `(engine, prompt, date)` probes in SQLite/Postgres; support optional 3x sampling confidence bands.
* **Scheduled Monitoring & Postgres (`app/repositories/`):** Implement `PostgresScanRepository` and a lightweight worker/cron for daily/weekly brand tracking + trend charts.
* **Citation Outreach CRM & PDF Export:** Track third-party citation URLs (`discovered` → `pitched` → `featured`) and export branded client PDF Gap Reports.

### Milestone 5: Hardening & Verification
* **Frontend Tests:** Vitest for state/graph transformers + Playwright E2E verifying WebGL fallback, `prefers-reduced-motion`, and scan-to-report flow.
* **Backend Tests:** Extend `pytest` suite for SSE streaming, graph endpoint, multi-provider aggregation, and repository contracts.
* **Performance Budget:** Verify >= 55–60 FPS on laptop GPU with 100+ citation nodes via `InstancedMesh` and clean WebGL context disposal on route changes.
