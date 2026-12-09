# AISEO improvement plan: less reading, more doing

This plan is for a coding agent working in this repository. It is split into phases. Each task lists its goal, files, implementation notes and acceptance criteria. Do the phases in order. Within a phase, the tasks are independent unless a task says otherwise.

---

## 0. Context you need first

**Product.** AISEO is an AI search visibility (GEO) SaaS. For a given site it:
1. Audits whether AI crawlers can read the site (a deterministic readiness score from 0 to 100).
2. Asks AI engines buyer-style questions and records who gets recommended (the visibility score).
3. Generates fixes (`/llms.txt`, JSON-LD, robots.txt rules, content rewrites) and verifies them live.

**Positioning.** Competitors such as Profound, Peec AI, Otterly, Scrunch, AthenaHQ, Ahrefs Brand Radar and Semrush's AI Toolkit mostly *monitor*. AISEO's edge is the closed loop of **audit, then fix, then verify**. Every design decision should make that loop visible.

**The problem this plan solves.** The site and workspace explain too much in paragraphs. Visitors stop reading. The goal is to replace explanation with things people can see and try.

### Stack
- **Backend:** FastAPI in `app/`.
  - Pydantic v2 models: `app/models/`.
  - SQLite repository: `app/repositories/sqlite.py`.
  - Services: `app/services/` (`auditor.py`, `scan_service.py`, `scoring.py`, `action_plan.py`, `generators.py`).
  - Routes: `app/api/routes.py`.
  - Plans and quotas: `app/core/entitlements.py`.
  - Auth: `app/core/auth.py`.
- **Frontend:** Next.js 15 App Router in `frontend/`.
  - Libraries: React Three Fiber with drei, GSAP with ScrollTrigger, and a zustand store (`frontend/src/store/useAiseoStore.ts`).
  - Tailwind 3.4 with CSS-variable tokens (`frontend/tailwind.config.ts`, `frontend/src/app/globals.css`).
- **Marketing page:** `frontend/src/app/page.tsx`. Sections render in this order:
  1. `Hero` (with `XRayHero`)
  2. `ProblemSection` (with `GeoStory`)
  3. `WorkflowSection`
  4. `FeaturesSection`
  5. `DemoSection`
  6. `PricingSection`
  7. `FAQSection`
  8. `FinalCTA`
- **Workspace:** `frontend/src/app/workspace/page.tsx`, with components in `frontend/src/components/hud/`.
- **3D:** `frontend/src/components/three/`.

### Hard rules (breaking these caused real bugs before)

**Content**
1. **No demo or sample-brand data by default.** The `kova-sandbox` example scan (`EXAMPLE_SCAN_ID` in `frontend/src/lib/api.ts`) may appear only when a user asks for the example. Marketing illustrations use generic names: "YourBrand", "Competitor A/B/C", "yourbrand.com".
2. **Never invent facts in generated fixes.** That means no placeholder prices, no made-up social links and no made-up URLs. If a fact is unknown, leave the field out and add a note.

**Colour tokens**
3. Colours come from tokens. Use `bg-canvas`, `bg-surface`, `text-ink`, `text-ink-2`, `text-muted`, `border-line`, `text-accent`, `accent-fg`, and the `success`/`warning`/`danger` tones.
   - Tokens are wrapped in `color-mix(... calc(<alpha-value>*100%) ...)`, so opacity modifiers like `bg-accent/10` work.
   - Do not hard-code hex values in new UI. The one exception is the existing `TONE` map in `XRayHero.tsx`.

**3D scenes**
4. Wrap every scene in `SceneShell` (or follow its pattern).
5. Use `frameloop="demand"`, and call `invalidate()` after **every** state change, including the last step of a GSAP timeline.
6. Every scene needs a 2D fallback (see `HeroOrbitFallback.tsx` and `ScrollWorkflowFallback.tsx`) and `WebGLGuard`.
7. Do not use drei `<Html>` for labels. Use the shared `SceneLabels.tsx` layer, which projects all labels with one projector. Per-label `<Html>` had a mount race and drew over panels.

**Motion**
8. GSAP `fromTo` tweens inside timelines that run later must set `immediateRender: false`. Otherwise they hide elements at mount.
9. Every animation must respect `usePrefersReducedMotion()` from `components/three/useScenePalette.ts`. With reduced motion, show the final state with no movement.

**Layout and performance**
10. Mobile (390px) must have no horizontal scroll. Pinned and scroll-driven layouts apply from the `lg:` breakpoint up. Below that, show still frames inline.
11. Load heavy scenes through `components/three/DynamicScenes.tsx` (`next/dynamic` with `ssr: false`). Homepage first-load JavaScript is about 167 kB today. **Keep it under 185 kB.**

**Repository hygiene**
12. **Do not overwrite the owner's uncommitted work.** Run `git status` first. Many files have uncommitted edits by the owner, including `FeaturesSection.tsx`, `WorkflowSection.tsx`, `Hero.tsx`, `XRayHero.tsx`, `PricingSection.tsx`, `OverviewView.tsx` and several backend files. Build on top of them. Never revert or discard them, and never commit them on the owner's behalf.

### Build, test and preview
- **Backend tests:** run `pytest` from the repository root. All tests must pass, and new backend logic needs tests in `tests/`.
- **Type check:** run `cd frontend && npx tsc --noEmit`.
- **Preview builds:** the owner often has `next start` running on `.next` (port 3000), so **do not build into `.next`**. Use:
  ```
  cd frontend
  NEXT_DIST_DIR=.next-preview npx next build
  NEXT_DIST_DIR=.next-preview npx next start -p 3001
  ```
  This build rewrites `frontend/next-env.d.ts` and `frontend/tsconfig.json`. Restore both with `git checkout -- frontend/next-env.d.ts frontend/tsconfig.json` before committing.
- **Verify in a real browser.** Check at 1440×900 and 390×844, and once with `prefers-reduced-motion: reduce`. Look for console errors and horizontal overflow, and confirm every animation reaches its end state.
- **Clean up test data.** Delete any scans you create while testing, and the outreach rows they create automatically. The owner's real scans must stay.

---

## 1. Design principles for every task

Apply these to every screen you touch.

1. **Word budget per section:** a headline of at most 12 words and body copy of at most 20 words. Longer detail goes behind a hover, an expand, a tab or a tooltip.
2. **Show, then label.** Each section has one primary visual the user can interact with. Text annotates the visual; it does not replace it.
3. **One big effect per section, and few in total.** The site already has the X-ray lens, the scroll story, the orbit and the isometric flyover. Add **one** more big effect (the point cloud, task 2.3) and no others. Prefer small interactions everywhere else.
4. **Use numbers instead of sentences.** "3 of 5 AI bots blocked" says more than a sentence about robots.txt. Animate numbers counting up when they enter the viewport.
5. **The user's own data beats illustration.** Where a cheap real result exists (the readiness audit), show it instead of a mock.
6. **Make each action feel finished.** Every action (copy a fix, verify, mark done) gets immediate visual feedback: a state change, a score delta or a check mark.

---

## Phase 1: Instant X-ray on the visitor's own URL (highest impact)

Today the hero X-ray shows a generic illustrated page. The aim is to let visitors type their URL and see **their own** site in the lens within about 5 seconds. Only the deterministic site audit runs, which calls no AI engine and costs almost nothing.

### 1.1 Backend: a public endpoint for the audit only
- **Files:** `app/api/routes.py`, `app/services/auditor.py` (reuse `audit_website`), a new model in `app/models/audit.py`, and a new test in `tests/`.
- **Add** `POST /audit/quick` with body `{ "url": str }`.
  - Call `audit_website(url, check_js_diff=False)`.
  - Return a compact `QuickAuditResponse` with:
    - `url` and `final_url`
    - `readiness_score`, plus `score_breakdown` (existing `ScoreComponent`s: crawlers, rendering, schema, llms, content)
    - `bots`: a list of `{name, allowed}` for GPTBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot and the others already audited
    - `has_llms_txt`
    - `jsonld_types`: a list of strings
    - `price_visible_in_html`: bool
    - `title`
    - `h1`
    - `top_issues`: at most 3 items of `{label, severity: "bad" | "warn", points_lost}`
  - Reuse the existing fields on `TechnicalAuditResult`. Do not re-implement any checks.
- **No auth required**, but **rate-limit by client IP**: 5 per 10 minutes and 30 per day. An in-memory token bucket is acceptable. When over the limit, return 429 with `retry_after`.
- **Cache by normalised origin for 15 minutes** (in memory is fine).
- **SSRF:** `validate_public_url` must still run. Add a test that a private IP (for example `http://127.0.0.1`) is rejected with 400.
- **Do not save** quick audits as scans in the database.
- **Acceptance criteria:**
  - A test covers the success shape (use `respx` or monkeypatch `httpx` the way existing auditor tests do).
  - Tests cover rate limiting and SSRF rejection.
  - `pytest` passes.

### 1.2 Frontend: a URL box in the hero
- **Files:**
  - `frontend/src/components/marketing/Hero.tsx`
  - `frontend/src/components/marketing/XRayHero.tsx`
  - `frontend/src/lib/api.ts`: add `quickAudit(url)`
  - `frontend/src/types/aiseo.ts`: add `QuickAuditResponse`
- **Hero layout:**
  - Keep the headline.
  - Replace the paragraph with a one-line URL input plus an "X-ray my site" button, so the user stays on the page.
  - Keep the secondary "Open Workspace" link small, under the input.
  - Body text must stay at 20 words or fewer.
- **XRayHero data:**
  - Refactor the hard-coded `REGIONS` into props: `regions: Region[]`, `source: "illustration" | "live"`.
  - Default to the current generic illustration.
  - When a quick audit returns, map the response to regions:
    - Bots row: blocked bots shown with ✕.
    - Content row: whether the title, H1 and price are visible in raw HTML.
    - Schema row: the JSON-LD types found, or "none".
    - `/llms.txt` row: present or missing.
  - The top strip becomes the real domain plus the readiness score, counted up with GSAP.
- **States:**
  1. **Idle:** the current tour animation.
  2. **Loading:**
     - Run a scan beam across the card. Re-use the beam idea from `SiteXRayStack`, done as a CSS/GSAP gradient sweep, not WebGL.
     - Show rotating micro-status text, at most 4 words each: "Reading robots.txt…", "Checking raw HTML…".
  3. **Result:**
     - The lens auto-tours the user's regions once, worst issue first.
     - Under the card, show at most 3 issue chips, such as "GPTBot blocked · −12".
     - Show one call to action: "Fix these in the workspace →". It links to `/workspace?url=<encoded>` so the workspace scan form opens prefilled (the workspace already syncs `scan` and `tab` search params; add a `url` prefill to `QuickScanForm`).
  4. **Error:** a single inline line ("Couldn't reach that site. Check the URL."). The illustration stays.
  5. **429 (rate limited):** "You've used today's free checks. Sign up to keep going." Link it to the auth modal.
- **Acceptance criteria:**
  - Enter a real public URL and get a result in 10 seconds or less.
  - The lens shows that site's real data.
  - Reduced motion shows the result instantly with no tour.
  - At 390px the input and card stack with no overflow.
  - There is no Kova or other sample brand anywhere.

### 1.3 Remove the duplicate entry point
- Once 1.2 ships, `DemoSection` ("Try it on your own site") duplicates the hero.
- Reduce it to a short band with **numbers only**: "~5 s site check · 3 AI engines · fixes you can paste".
- Or remove it from `page.tsx`. Prefer removal if the page feels long.
- Update the `#demo` anchors in `Navbar`, `Hero` and `FinalCTA` to `#top` or the hero input, which should be focused on click.

---

## Phase 2: Cut copy across the marketing site

Set the target with a word count of the rendered page. Total visible words on the homepage, excluding FAQ answers that start collapsed, should drop from about 1,000 to **under 450**.

### 2.1 Why GEO story (`GeoStory.tsx`, `ProblemSection.tsx`)
- Cut each of the 5 step bodies in `STEPS` to **one line of at most 14 words**. The scene already shows the rest.
- Cut the `ProblemSection` intro paragraph to a single line, or remove it.
- If the "What changed, in detail" comparison table is still present, put it behind a disclosure button ("Compare with traditional SEO"), closed by default. The owner may already have removed it; check first.
- **Acceptance criteria:**
  - All story behaviour still works: pinned stage, one scene per step, reverse scroll, reduced-motion still frames, and phone frames.

### 2.2 Features as interactions, not descriptions (`FeaturesSection.tsx`)
Keep the Answer Orbit card. Shorten its paragraph to 1 line and its chips to at most 3. Then replace the text in each of the three bento cards with a small interaction:

- **5-layer X-ray card: an interactive checklist.**
  - Each of the 5 rows is a toggle: hovering or tapping flips it from ✕ to ✓.
  - A mini readiness meter at the top rises with each fix, using the real weights: crawlers 20, rendering 25, schema 20, llms 15, content 20.
  - Copy is one line: "Fix a layer, watch the score move."
- **Action Plan card (rename any remaining "Fix Studio" labels to "Action Plan"): code ↔ AI view toggle.**
  - The card shows a small JSON-LD snippet.
  - A segmented control switches between "Code" and "What AI reads". The second view shows the extracted facts as chips: name, price, rating.
  - Add a fake "Verify" button that animates a check mark and "+15".
- **Outreach & Trends card: a mini sparkline** that draws on enter, showing share of voice rising over 6 weeks, plus 3 domain chips ("g2.com", "reddit.com", "capterra.com") that pulse in one after another.
  - Follow the dataviz rules already used in the workspace: a single hue, no legend, and a label on the end value only.
- **Acceptance criteria:**
  - Each card has at most 15 words of body text.
  - Every interaction works by keyboard: the toggles are buttons with `aria-pressed`.
  - Reduced motion shows the "after" state.

### 2.3 Point-cloud final call to action (`FinalCTA.tsx` plus a new `components/three/CitationCloud.tsx`)
This is the one new "big effect" from the reference list (the "point cloud portrait").

- **Concept:**
  1. About 2,500 points start as three loose clusters labelled "Competitor A/B/C". The points stand for the sources AI engines cite.
  2. When the section scrolls into view (ScrollTrigger, once), the points swirl and reform into the word **"YourBrand"**. This is the "you make the shortlist" payoff that matches the end of the GeoStory.
  3. Moving the pointer scatters nearby points with a repel radius of about 80px, and they spring back.
- **Implementation:**
  - Use R3F `points` with a custom `shaderMaterial`. Generate the target positions by sampling the pixels of the word drawn on an offscreen 2D canvas.
  - Interpolate in the vertex shader with a `uProgress` uniform driven by GSAP. Pass the pointer as a uniform.
  - Use `frameloop="demand"`, but call `invalidate()` on every pointer move and during the GSAP tween only. Do not keep rendering while idle.
  - Use DPR at most 1.5, and 1,200 points under 768px.
  - Colours come from `useScenePalette`: competitors in `muted`, the brand in `accent`.
  - **Fallback:** a static SVG of the word built from dots. Use it with reduced motion, without WebGL, and for server rendering.
  - Load it through `DynamicScenes.tsx`.
- **Copy:** the headline "Get on the shortlist." and one button, "X-ray my site". The button scrolls to the hero input and focuses it. Remove the second paragraph.
- **Acceptance criteria:**
  - The formation completes in about 1.6 s.
  - The repel works.
  - There is no frame loop while idle: check with the Performance panel.
  - The homepage first-load JavaScript budget still holds.

### 2.4 Hero, Workflow, Pricing and FAQ copy
- **`WorkflowSection.tsx`:**
  - Each step keeps its title and badge.
  - Shorten each summary to at most 12 words.
  - Make the badge a number where possible ("0–100", "3 engines", "1 click").
- **`PricingSection.tsx`** (the owner is editing this file, so merge carefully):
  - Show at most 4 feature lines per plan, then "See all features" to expand.
  - Add a monthly/annual toggle if it is missing; `entitlements.py` already has both prices.
- **`FAQSection.tsx`:**
  - All questions start collapsed (an accordion).
  - Each answer is at most 40 words.
  - Show at most 6 questions.
- **Acceptance criteria:**
  - The homepage word-count target above is met.
  - No section has a paragraph longer than 2 lines at 1440px.

---

## Phase 3: Workspace that shows more and says less

Files are in `frontend/src/components/hud/`. Read each file fully before changing it. `OverviewView.tsx` has uncommitted edits by the owner (a plan badge).

### 3.1 Overview: one score, three actions
- **Top of `OverviewView`:**
  - Show one large combined score with the readiness and visibility rings beside it. `compute_overall_score` weights them 0.45 for readiness and 0.55 for visibility.
  - Show a delta chip against the previous scan of the same brand ("▲ 6 since Nov 28"). Data comes from `/brands/{brand}/trends`.
- **Directly under the score:** exactly **3 "Do this next" cards**, taken from the action plan (`fetchActionPlan`, highest impact first). Each card shows:
  - the title, at most 8 words
  - the points gain ("+12")
  - effort ("5 min")
  - one primary button that opens that action in the Action Plan tab
- **Move the explanatory sentences** (what readiness means and how the scores are computed) into `ⓘ` tooltips.
- **`ScoreBreakdown`, `ShareOfVoice` and `PromptBrandGrid` stay**, but go below the fold under a "Details" heading.
- **Acceptance criteria:**
  - At 1440×900, the score and the three actions are visible without scrolling.
  - There are no paragraphs above the fold.

### 3.2 Answer cards: highlight, do not print (`AnswerCard.tsx`)
- **Collapsed by default.** Show:
  - the engine logo or name
  - rank as a large number, or "Not mentioned"
  - **only the sentence that mentions the brand**, with the brand name highlighted using `bg-accent/15`
  - competitor names as chips
- **"Show full answer"** expands the full text.
- **Cited URLs** appear as favicon chips (`https://www.google.com/s2/favicons?domain=...` is acceptable) with the domain on hover.
- **If the brand is absent**, show the sentence naming the top competitor, highlighted in a muted tone, with the label "Recommended instead".
- **Sentiment:** the model already has `sentiment` (`app/models/visibility.py`). Show it as a small coloured dot with a tooltip, not as text.

### 3.3 Scan-complete pull-back reveal (`LiveScanView.tsx`, `AnswerOrbit.tsx`)
This is the "pull-back reveal" from the reference list, used inside the product.

1. When `scan_complete` arrives, the final score number scales up in the centre of the live view, held for about 600 ms.
2. Then it shrinks into the centre of the Answer Orbit while the camera dollies back from close range to the default orbit framing, over about 1.4 s. Engines and domains fade in from the centre outward.
3. Make it skippable: any click or key press jumps to the end state.

- Reduced motion cuts straight to the result.
- Use GSAP on the camera position, call `invalidate()` on every update, and set `immediateRender: false`.
- Do not change the orbit's data model (`lib/answerOrbit.ts`).
- **Acceptance criteria:**
  - The transition plays once per completed scan.
  - Opening an existing scan from history does **not** play it.

### 3.4 Verify feedback (`ActionPlanSection.tsx`)
- After `/scans/{id}/actions/verify` returns:
  - Each newly passing action animates a check mark.
  - The overall score counts from the old value to the new one, using `useCountUp`.
  - A "+N points" chip floats up once.
- If nothing changed, say exactly which check still fails, in one line, for example "robots.txt still blocks GPTBot".
- Keep the current behaviour when the page fetch fails: verify nothing and show the fetch error.

---

## Phase 4: Reasons to come back (retention)

### 4.1 Scheduled re-scans actually run
- `/schedules` routes and storage already exist, but **nothing executes due schedules**. Confirm this by searching `app/` before building.
- **Add a runner:**
  - It starts on FastAPI startup (lifespan) and wakes every 5 minutes.
  - It picks the schedules that are due and runs the normal scan pipeline (`scan_service`) with the owner's plan entitlements, counting against `monthly_scan_quota`.
  - It stores the result as a regular scan and updates `next_run_at`.
  - Guard against double runs with a per-schedule lock or row status.
- **Tests:** cover due-selection logic and quota enforcement with time injected (do not sleep in tests).

### 4.2 Weekly change digest
- After a scheduled scan, compute the differences from the previous scan of that brand:
  - score delta
  - engines gained or lost
  - new competitor mentions
  - newly cited domains
- Show them in the workspace as a "Since last scan" strip at the top of Overview: at most 4 chips, each with an arrow and a number.
- Send email only if an email provider is already configured. Otherwise build only the in-app strip and leave a `TODO(email)` comment. **Do not add a new paid dependency without asking.**

### 4.3 Shareable scorecard
- Add `GET /scans/{id}/scorecard.png`: a 1200×630 image showing the domain, overall score, readiness and visibility, the 3 engines with ✓ or ✕, and the date.
  - Render it in the frontend with Next.js `ImageResponse` at `frontend/src/app/api/scorecard/[id]/route.tsx`, which is the simpler option.
- Add a "Share" button in the `TopBar` actions that copies a public link.
- **Public sharing must be opt-in per scan.** Add an `is_public` flag; by default nothing is shared.
- Only scans the user owns can be shared.

### 4.4 Competitor race view (optional, after 4.1)
- In `TrendsView.tsx`, add a "Race" mode: share of voice over time per brand, with your brand in the accent colour and competitors in muted grey.
- Label lines at their end points instead of using a legend.
- Animate the lines drawing on first render only.

---

## Phase 5: Close the competitive gaps (backend, larger)

These are product gaps relative to Profound and Peec. Each one needs its own design discussion with the owner before you build it. **Do not start without approval.**

1. **More engines.** Today the engines are `gemini`, `perplexity` and `openai`, with some simulated when keys are missing. Competitors cover 5–8, including Google AI Overviews and AI Mode, Claude and Copilot. Add a provider interface entry per engine and update `allowed_engines` in `entitlements.py`.
2. **Repeated runs to handle answer variance.** Run each prompt N times (configurable; 3 by default on paid plans) and report the mention rate as a percentage with a range, not a single yes/no. This affects `scan_service.py`, the visibility models and `ShareOfVoice`.
3. **Sentiment and accuracy.** The `sentiment` field exists. Add a "Pricing hallucination" check that compares the price in the answer with `price_snippets` from the audit, and raise an alert when they differ.
4. **Prompt discovery.** Suggest buyer prompts from the site's content and category, rather than requiring users to write them.

---

## Delivery checklist for every task
- [ ] Ran `git status` before starting. Owner's uncommitted edits are preserved.
- [ ] `pytest` passes, and new backend logic has tests.
- [ ] `npx tsc --noEmit` is clean.
- [ ] Preview build made with `NEXT_DIST_DIR=.next-preview`, and `next-env.d.ts`/`tsconfig.json` restored afterwards.
- [ ] Checked at 1440×900, at 390×844 and with reduced motion: no console errors, no horizontal scroll, and animations reach their end state.
- [ ] Homepage first-load JavaScript is at most 185 kB.
- [ ] No sample or demo brand data appears by default, and no invented facts.
- [ ] The word budget is respected (section copy at most 20 words, headline at most 12).
- [ ] Test scans and outreach rows created during testing are deleted.
- [ ] One focused commit per task, with a plain-English message describing the user-visible change.

## Suggested order and rough size
| # | Task | Size | Why this order |
|---|------|------|----------------|
| 1 | 1.1 and 1.2 Instant X-ray on own URL | M | Biggest engagement gain; replaces the most copy |
| 2 | 2.1, 2.4 and 1.3 Copy cuts | S | Fast, directly fixes "too much text" |
| 3 | 3.1 and 3.2 Overview and answer cards | M | Workspace equivalent of the copy cut |
| 4 | 2.2 Interactive feature cards | M | Shows the audit, fix and verify loop |
| 5 | 3.4 Verify feedback | S | Rewards the core loop |
| 6 | 2.3 Point-cloud final call to action | M | The single new signature effect |
| 7 | 3.3 Pull-back reveal | S–M | Polish on the scan's best moment |
| 8 | 4.1 and 4.2 Scheduler and digest | M | Retention; schedules already have an API |
| 9 | 4.3 Scorecard | S–M | Free distribution |
| 10 | Phase 5 | L | Needs owner sign-off first |
