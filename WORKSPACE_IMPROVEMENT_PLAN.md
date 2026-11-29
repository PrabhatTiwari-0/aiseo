# AISEO Workspace — Tab-by-Tab Audit & Improvement Plan

Generated from live code inspection and Puppeteer screenshot QA across all 5 `/workspace` tabs (`Constellation`, `Site X-Ray`, `Outreach`, `Parity & Trends`, `Fix Studio`), modals (`ScanModal`, `CommandBar`), `2D` fallback, and mobile (`390×844`).

---

## 1. How Each Tab Works Today

| Tab | Purpose | Primary Data & Interactions |
| --- | --- | --- |
| **Constellation** | 3D force-directed graph of Brand → Prompts → Competitor Brands & Cited Domains | Filter by engine (`All`, `Gemini`, `Perplexity`, `OpenAI`), camera presets (`ISO`, `TOP`, `RESET`), click nodes to inspect in `NodeInspectorDrawer`, run live follow-up `PromptSimulatorBar`, or toggle `2D` matrix (`Citation2DFallback`). |
| **Site X-Ray** | 5-layer technical crawlability stack (`robots.txt`, `SSR vs JS`, `JSON-LD`, `/llms.txt`, `Answer-First RAG`) | Click 3D slabs or `01`–`05` pills in `XRayInspectorPanel` to inspect findings, bot statuses, JS-diff metrics, and jump to `Fix Studio`. |
| **Outreach** | Off-site citation seeding CRM | Lists third-party cited URLs (`discovered` → `pitched` → `featured` → `ignored`), supports adding custom URLs and saving outreach notes via `/api/outreach`. |
| **Parity & Trends** | Multi-engine comparison & historical score tracking | Displays Gemini / Perplexity / OpenAI score cards, SVG trend line chart (`Overall`, `Visibility`, `Tech Readiness`), and scan snapshot table via `/api/brands/{brand}/trends`. |
| **Fix Studio** | Ready-to-deploy GEO code artifacts | Displays Before/After Answer-First H2 rewrites plus copyable `/llms.txt`, `robots.txt`, `Organization`, `SoftwareApplication`, and `FAQPage` JSON-LD blocks. |

---

## 2. Concrete Bugs & UX Gaps Found in Visual QA

### Critical / High-Priority Fixes

1. **Site X-Ray 3D Framing & Clipped `<Html>` Labels (`SiteXRayStack.tsx`)**
   - **Observed:** Layer `01` slab and label are clipped off the top; Layer `05` slab is clipped at the bottom; Layers `03`, `04`, `05` `<Html>` cards (`w-56` at `x = 4.2`) are cut off by the right-hand `XRayInspectorPanel`.
   - **Fix:** Pull camera back & center the stack (`position: [7.8, 3.6, 14.5]`, `fov: 40`, group `position={[-1.8, -0.2, 0]}`), and replace wide `w-56` `<Html>` cards with compact, non-overlapping index tags (`01 // GATEKEEPER · CRITICAL`) so the right inspector panel holds the full details cleanly without clipping.

2. **Mobile 3D Canvas Height Collapse & Simulator Overflow (`workspace/page.tsx`, `PromptSimulatorBar.tsx`)**
   - **Observed (`390×844`):** On mobile, `SceneShell` uses `h-full w-full` inside a `min-h-[460px] flex-1` container without an explicit height, causing the WebGL canvas to render at ~180px height and leaving a large blank gap above the `ISO / TOP / RESET` controls. `PromptSimulatorBar` also crowds/clips near the right edge on `390px`.
   - **Fix:** Give the 3D viewport container explicit responsive height (`h-[460px] lg:h-full`) and stack/wrap `PromptSimulatorBar` cleanly on `< 640px` screens.

3. **Context-Irrelevant `LeftRail` Controls (`LeftRail.tsx`)**
   - **Observed:** `ENGINE FILTER` (`All / Gemini / Perplexity / OpenAI`) and `3D LEGEND` (`Target Brand (Octahedron)...`) remain visible in `Site X-Ray` and `2D` mode where they have no effect.
   - **Fix:** Only render `ENGINE FILTER` when `activeWorkspace === "constellation"`, and only render `3D LEGEND` when `activeWorkspace === "constellation" && renderDimension === "3d"`. In `Site X-Ray`, show a concise **5-Layer Readiness Summary** in that rail slot instead.

4. **Constellation Initial Camera & Node Spread (`CitationConstellation.tsx`, `graphLayout.ts`)**
   - **Observed:** Initial camera `[0, 14, 42]` shows mostly empty canvas with distant nodes near the viewport edges.
   - **Fix:** Tighten force-layout spread or adjust default `iso` camera preset (`[0, 11, 32]`) and show subtle labels on primary prompt/domain hubs so the graph reads immediately on load.

### Medium-Priority Functional & UX Improvements

5. **Outreach CRM Completeness (`OutreachBoard.tsx`)**
   - **Observed:** Sandbox only populates 1 card (`g2.com`) even though 6 cited domains exist in the report (`top_citation_urls`), and notes are cramped into a single small input.
   - **Fix:** Seed sandbox outreach targets from all unique cited domains in `report.visibility` (not just a single item), add a **Prompt Source** tag showing *why* the URL matters, and add a one-click **"Copy Pitch Angle"** template button.

6. **Parity & Trends Single-Snapshot & Comparison UX (`TrendsView.tsx`)**
   - **Observed:** With 1 scan, the SVG chart shows a single dot in an empty grid with no X-axis timestamps.
   - **Fix:** Add formatted X-axis date labels, a horizontal target/benchmark line, an **Engine Parity Bar** comparing mention rate & rank across Gemini/Perplexity/OpenAI, and a clear empty-state prompt when `< 2` scans exist ("Run a second scan after deploying fixes to plot score progression").

7. **Fix Studio Actionability (`FixesStudio.tsx`)**
   - **Observed:** All 5 code blocks work well, but users cannot see which specific `Site X-Ray` blockers each block resolves or export them together.
   - **Fix:** Add a **Deployment Checklist** bar at the top linking each artifact to its live audit status (`Blocked` / `Missing` / `Pass`) and a **"Download All Fixes (.md)"** or **"Copy All JSON-LD"** action.

8. **Dark Theme Verification Pass**
   - **Fix:** Verify all 5 tabs, `SceneShell` backgrounds, `<Html>` floating labels, `OutreachBoard`, `TrendsView`, and `FixesStudio` in Dark Mode (`data-theme="dark"`).

---

## 3. Recommended Execution Order

1. **Phase A — Fix Visual & Layout Bugs (High Impact, Fast):**
   - Fix `SiteXRayStack.tsx` camera/label clipping.
   - Fix `workspace/page.tsx` mobile `h-[460px]` canvas height & `PromptSimulatorBar` mobile wrapping.
   - Make `LeftRail.tsx` context-aware per tab (`constellation` vs `xray`, `3d` vs `2d`).
   - Tighten `CitationConstellation.tsx` default framing.
2. **Phase B — Upgrade Tab Workflows:**
   - Enrich `OutreachBoard.tsx` (all cited domains + pitch helper), `TrendsView.tsx` (X-axis labels + single-snapshot guidance), and `FixesStudio.tsx` (audit status badges + bundle copy).
3. **Phase C — Re-verify with Screenshots (Light + Dark + Mobile):**
   - Re-run `npx tsc --noEmit && npm run build` and capture updated screenshots of all 5 tabs in Light, Dark, and Mobile (`390×844`).
