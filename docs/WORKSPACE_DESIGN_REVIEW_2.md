# Workspace redesign, review 2: 7 Dec 2026

**For:** a coding agent continuing `docs/WORKSPACE_DESIGN_SPEC.md`.
**Result:** the redesign took the design critique from **19/40 to 27/40**. The spec's target is 28/40 or more.
**Snapshot:** `.impeccable/critique/` (latest file for `frontend-src-app-workspace-page-tsx`).

All rules in `docs/IMPROVEMENT_PLAN.md` §0 and `WORKSPACE_DESIGN_SPEC.md` still apply.

## How it was checked
- **Builds:** production preview build. Backend tests: 37 pass. TypeScript: clean. Workspace first-load JavaScript is 189 kB (was 181 kB).
- **Two independent reviews:**
  - **A design review:** 99 screenshots covering both scans (spendsmate and kova-sandbox), light and dark, desktop and phone.
  - **The same measurement script as the first critique**, so the numbers are directly comparable.
- **A functional run:** hero → "Fix these in the workspace" → prefilled scan modal → scan → new tabs. The test scan was deleted afterwards.

## What the measurements show (worst tab, before → after)

| Metric | Before | After | Spec target |
|---|---|---|---|
| Uppercase tracked labels | 16 | **0** | 0 ✅ |
| Text < 12px | 48 | **6** (10px avatar letters in competitor chips, AI answers only) | 0 ⚠️ |
| Text < 4.5:1 contrast (light) | 34 | **2–3** | 0 ⚠️ |
| Controls < 32px tall | 37 | **6** | 0 ⚠️ |
| Font sizes | 9 | 5–7 | ≤ 6 ≈ |
| Font families | 3 | 2 | 2 ✅ |
| Text blocks > 20 words | 11 | ≤ 2 | ≤ 1 ≈ |
| Action plan height (kova) | 3,134px | ~900px (918 with a row expanded) | ≤ 1,600 ✅ |
| AI answers height | 2,203px | 900px | ≤ 1,000 ✅ |
| Filled primary buttons at once | 3 | up to 3 (Overview, simulated) | 1 ❌ |
| Detector URL findings per page | 9–49 | 1–4 | |

**Notes on the remaining detector findings:**
- `side-tab` flags the intended active-nav accent bar, so it's a false positive.
- `overused-font` is the deliberate single-family choice.
- `nested-cards` remains on Site audit (`div.space-y-2.5 > div.overflow-hidden.rounded-card`), Action plan (`div.transition-colors.duration-700`) and Trends (`section.rounded-card > div.relative.overflow-hidden`).

**Contrast left to fix:**
- `#b45309` on `#f4ede2` / `#f4ede3` gives 4.3:1. Seen on the "Partial" and "Simulated" badges.
- `#71717a` on `#f4f4f5` gives 4.4:1. Seen on count badges and on "Not measured" in Trends.
- Dark mode: `#788078` on `#121512` passes at 4.52:1, with no margin.

## What's now good (keep it)
- **App shell:** sidebar with Monitor/Improve groups, engines block, project switcher with dated history, slim top bar, phone tab bar with labels.
- **The answer drawer:** chat-style reply, highlighted brands, footnoted sources, a "Why you were left out" callout, `?item=` in the URL, Esc returns focus to the row.
- **Site audit:** list with a detail panel, the robots.txt bot table, and the correct selected-row style.
- **`LAYER_META` and `severity()`:** names, severities and gains agree across Overview, Site audit and Action plan. kova: 15+10+7+7 = 39, so 61 → 100.
- **Type and colour:** one font family, sentence case, and dark mode that holds up.
- **Keyboard:** `g a` switches tabs, `Enter`/`Esc` work on rows, and ⌘K lists the shortcuts.

---

## Fix list

### D1. [P0] Visibility contradicts itself
- **On AI answers:**
  - The four number tiles say "Not measured" (`AnswersView.tsx` ~l.100–108).
  - The filter right below says "Mentioned 2 · Not mentioned 2".
  - The table shows ranks, competitors and sources.
- **Elsewhere:**
  - Outreach counts simulated citations ("g2.com · 4×").
  - kova's Overall 52 includes simulated visibility, while its tiles say "Not measured".

**Fix:** one helper, `visibilityState(report): "measured" | "simulated" | "unconfigured"`, in `lib/`. Every view uses it.

| State | Tiles | Table rows | Outreach | Overall score |
|---|---|---|---|---|
| `measured` | Real values | Normal | Normal | Normal |
| `simulated` | Show the simulated values **with a `Simulated` StatusPill** inside the tile ("2 of 4 · Simulated"). Never "Not measured" next to visible data | Get a subtle `Simulated` tag in the "You" column header (not per row) | Excludes simulated citations (round-3 R3) | Labelled "Readiness only" when visibility isn't measured, or simulated visibility is excluded (pick one and apply it everywhere, including the sandbox) |
| `unconfigured` | Empty states | Table not shown | | |

**Owner decision (7 Dec 2026): show simulated answers, clearly labelled.**
- Keep the answers table and drawer, and show simulated numbers with a `Simulated` badge.
- Keep simulated visibility **out of the Overall score** (Overall = readiness, labelled "Readiness only") **and out of Outreach**, including on the example scan.
- Use one slim "Connect engine" banner instead of repeated empty states.
- Don't build the "hide until connected" or "free hosted probes" alternatives.

### D2. [P1] Too many empty states and filled buttons when visibility is simulated
- **Overview:**
  - 2 "Not measured" tiles, a full Share-of-voice empty card and a full "Who AI recommends" empty card.
  - Four "Connect engine" calls to action, 2 of them filled, plus New scan.
- **Trends:** 2 "Schedule weekly scan" buttons.
- **Site audit and Action plan** (spendsmate): 2 filled buttons each.
- **Answer drawer:** 2 filled buttons.

**Fix:**
- **One banner instead of the repeated empty states.** Directly under the Overview page header, a single compact row (48px): engine logos, "Visibility is simulated, connect an engine to measure real answers", and an **outline** `Connect engine` button. When that banner shows, hide the Share-of-voice and Who-AI-recommends cards, or collapse them to a single 1-line row each.
- **Number tiles:** go into the two-tile state, Overall (labelled per D1) plus Site readiness, rather than showing 4 tiles with 2 empty.
- **Buttons:** every in-page call to action other than the page's single primary is `variant="secondary"` or ghost. The top-bar `New scan` is the only filled button, except where the page's core action is primary: Action plan → `Verify all`, drawer → `Fix this`.
- **Site audit:** hide `Open fix in action plan` when `severity === "success"`.
- **Trends:** one `Schedule weekly scan` (in the empty state), removed from the header actions.

### D3. [P1] The sidebar scrolls away
- **Problem:** `AppSidebar.tsx` l.253, `<aside className="hidden shrink-0 flex-col …">`, has no `sticky top-0 h-screen`. On scrolled Overview and Trends, the switcher and navigation scroll out of view.
- **Fix:**
  - Add `sticky top-0 h-screen`, and make the nav region `overflow-y-auto`.
  - Close the project-switcher popover on `Esc` and on an outside click. Today it stays open under ⌘K.

### D4. [P1] Action plan: Gain bar is wrong and columns don't line up
- **Gain bar:** `ActionPlanSection.tsx` l.573 draws `Meter value={item.earned_at_scan} max={maxGain}`, the layer's current score, not the gain. On kova, "+15" shows an empty bar and "+7" a fuller one. **Use `value={gain}`**, the same as the Overview "Biggest wins" table.
- **Columns:** the Effort and Gain headers (x≈1120 / 1219) don't sit above their values (x≈975 / 1060). On spendsmate, row 1's effort pill is in a different column from rows 2–4. **Build the header and rows on one grid template**, e.g. `grid-cols-[32px_minmax(0,1fr)_104px_96px_140px_120px]` (checkbox, title, effort, gain, status, actions), or use `DataTable`.
- **Code panel:** `<pre>` text runs into the right border. Add `pr-4 overflow-x-auto`.
- **Projection ring:** the ghost arc (grey-teal) dominates and the current arc is red or amber, so "now" is hard to read.
  - Draw the current arc in the severity colour.
  - Draw the gain in a dashed or 35%-opacity accent.
  - Label it inside: "61 now".

### D5. [P2] Phone tables hide the column that matters
- **AI answers:** only the Question column shows on a phone, and the "You" pill is off-screen.
- **Action plan:** titles truncate to "Publish an …", and the Gain header has no values under it.
- **Fix:** in `DataTable`, below 768px, render each row as a **two-line list item**.
  - Line 1: the title (up to 2 lines).
  - Line 2: the `StatusPill` (You / status), engine logo, gain and effort.
  - Number tiles on a phone use a 2×2 grid. Empty tiles become compact (≤ 64px tall).
  - Reset scroll to the top when switching tabs on a phone.

### D6. [P2] Site audit "what AI crawlers see" isn't the signature view yet
- **Problem:** without a headless check, Rendering compares raw HTML against a made-up "Minimum target for SSR" (`SiteAuditView.tsx` ~l.34–50, `Math.max(rawWords, 300)`). On kova that draws two identical full bars, "410 vs 410". The layer also shows "Pass" next to a "No pricing signal in HTML" warning chip.
- **Fix:**
  - When `js_diff` wasn't run, show **one** bar (raw-HTML words) plus a secondary button `Compare with rendered page`. It re-runs the audit with `check_js_diff`, where the plan allows it; otherwise show an upgrade hint. Never compare against an invented target.
  - When the headless check ran, show the two bars and the H1, price and FAQ chips.
  - A pass with a warning detail shows `Pass` with a warning-ink detail line, not a warning chip.
  - **Plain wording:**

    | Replace | With |
    |---|---|
    | "SSR/SSG" | "server-rendered" |
    | "possible JS-rendering trap" | "content needs JavaScript" |
    | "client-side JS" | "JavaScript" |

### D7. [P2] Trends and Outreach details
- **kova Trends:**
  - The scan-history table renders only its header row (no rows, no empty message).
  - The legend lists Readiness (amber), but no amber line is drawn. Show only the series that are drawn.
- **spendsmate Trends:** says "Trends appear after your second scan" although there are 2 scans (Nov 30 and Dec 7, same values). Change the copy to "No change between your 2 scans yet". The ghost preview draws a fake rising 40 → 68 line that reads as real data, so use a flat or obviously sample shape at 20% opacity, labelled "Example".
- **Trends table:** dates in the code font. Use sans with `tabular-nums`.
- **Outreach:**
  - "Copy pitch" and "1 citation" wrap onto two lines; give them `whitespace-nowrap` and fixed column widths.
  - Replace the native status `<select>` with the `StatusPill` menu (spec §4.5).
  - The number tiles take 100px to say 1 / 1 / 0; use a compact single-row stat strip when values are under 10.
- **Code font outside code and numbers:** Trends engine pills ("Simulated", "Connect"), Outreach "1 citation", the "Readiness 61/100" label in the Action plan header, and "g2.com" as a 28px number value. Switch all of these to sans.

### D8. [P2] Answer drawer and table polish
- **Brand chips** leave a space before punctuation ("Pipedrive ,"). Render chip and punctuation without whitespace between them.
- **Footnotes** `[1][2][3]` are bunched at the end. Place each one after the sentence that cites that source, when the answer data has positions. Otherwise list the sources once, without markers.
- **"Add source to outreach"** looks disabled with no reason. Either enable it, or show a tooltip with the reason ("Simulated answers can't be added").
- **Edge line:** a 1px green line runs down the drawer's left edge. Remove the accent border from `Drawer`.
- **Table rows** wrap to two lines when there are 3 competitor chips. Show at most 2 chips plus "+1", with `whitespace-nowrap`, to keep 44px rows.
- **Competitor avatars:** the 10px uppercase letter avatars count as text under 12px. Make them 12px, or decorative-only (`aria-hidden`) at a 16px circle with 11px glyphs. Better: a site icon when there's a domain.
- **Dialog name:** the drawer has no `aria-labelledby`. Point it at the question heading.

### D9. [P3] Remaining accessibility and polish
- **Click-target size:**
  - Segmented controls are 28px; raise them to 32px (spec §5).
  - Checkboxes (Planned, Outreach select) are 16px; give them a 32×32 hit area with a padded label.
- **Contrast:**
  - `#b45309` on the amber subtle background: use `#92400E` for warning-ink on subtle backgrounds, or make the background lighter.
  - Muted text on `neutral-subtle`: use `--text-2` for badge text.
  - Dark mode: raise `--muted` to about `#8A928A`.
- **Duplicate number:** on spendsmate Overview, Overall 20 and Readiness 20 are the same fact twice. That resolves with D1/D2: show "Readiness only" once.
- **Errors:** "Couldn't load the action plan: Scan report not found." needs a next step ("Open latest scan" button). The boot error must not mention `uvicorn`; say "Can't reach the AISEO service. Retry" and give a retry button.
- **Global 3D command:** ⌘K still has a global "Switch to 3D view". Make it page-aware ("Show orbit" on AI answers, "Show 3D stack" on Site audit), or remove it.
- **`j` key with no row focused:** the first `j` opens the drawer on row 0, and after `Esc` focus lands on row 0 even when the drawer was showing row 1. Make `j/k` move focus only, `Enter` open, and Esc return focus to the row whose drawer was open.

### D10. [P2] The scan-complete screen was not redesigned
`LiveScanView.tsx` still uses the pre-redesign visual system. As seen after a real scan through the new layout:
- the serif "Example: scan complete" title
- "SITE READINESS SCORE" eyebrow
- the old `AnswerCard` with "KEY EXCERPT" and "What it searched for"
- all-caps "NOT MENTIONED" badges
- old wording ("Low raw HTML / JS shell trap")
- two filled buttons ("Open full report" and the top-bar "New scan")
- the simulated claim "Example mentioned in 1 of 3 answers"

**Fix:** rebuild it with the new components.
1. A `PageHeader` with the URL and "Scan complete".
2. A progress stepper.
3. The number strip, using D1 visibility rules.
4. The readiness rows from `LAYER_META`.
5. The first 3 answers as `AnswersTable` rows that open the drawer.
6. One primary button, `Open overview`.

Delete the remaining uses of `AnswerCard.tsx`, `LeftRail.tsx`, `NodeInspectorDrawer.tsx`, `SiteXRayChecklist.tsx` and `XRayInspectorPanel.tsx` if nothing else imports them.

---

## Order
1. **D1, D2, D10** together, since they share the visibility rules.
2. **D3, D4.**
3. **D5.**
4. **D6.**
5. **D7, D8.**
6. **D9.**

## Acceptance
- **Visibility:** on a simulated scan, no screen shows "Not measured" next to visible simulated data, and Outreach lists no simulated citations.
- **Primary buttons:** at most one filled primary per view.
- **Layout fixes:** the sidebar stays on screen while scrolling, and the Action plan Gain bars match their numbers with columns aligned.
- **Phone:** AI answers and Action plan show title and status/gain in every row at 390px.
- **Measurement re-run:** using `shots/critB2/measure.mjs`, the result is 0 text under 12px (decorative avatars excepted), 0 light-mode contrast failures (decorative "/" excepted), and 0 controls under 32px on desktop.
- **Re-critique:** 30/40 or higher.
