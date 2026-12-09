# Workspace redesign, review 3: 7 Dec 2026

**For:** a coding agent continuing `docs/WORKSPACE_DESIGN_SPEC.md` and `docs/WORKSPACE_DESIGN_REVIEW_2.md`.
**Score:** **28/40**. The trend is 19 → 27 → 28; the target was 30 or more.
**Snapshot:** `.impeccable/critique/` (latest file for `frontend-src-app-workspace-page-tsx`).

All earlier rules still apply. The owner's simulated-data decision is recorded in review 2, D1:
- Show simulated answers, labelled.
- Keep them out of the Overall score and out of Outreach.
- Use one "Connect engine" banner.

## How it was checked
- **Build:** production preview. Backend tests: 37 pass. TypeScript: clean.
- **First-load JavaScript:** workspace **160 kB** (was 189 kB); homepage 173 kB.
- **Design review:** about 80 screenshots covering both scans (spendsmate and kova-sandbox), light and dark, desktop and phone, plus the drawers, ⌘K and the switcher. It ran read-only, with every write request blocked.
- **Measurements:** the same script as before, plus 10 targeted checks.
- **Functional run:** hero → prefilled modal → real scan → new scan-complete screen. The test scan was deleted.

## Measurements (worst tab, review 2 → now)

| Metric | Review 2 | Now |
|---|---|---|
| Text < 12px | 6 | **0** |
| Controls < 32px tall | 6 | **4 checkboxes** (Action plan), **1** (Outreach); 16×16 native inputs inside 32×32 labels |
| Filled primary buttons per view | up to 3 | **1 everywhere** |
| Text below 4.5:1 contrast (light) | 2–3 | 1–4; one remaining pair, see R6 |
| Overview height | 1,294px | **1,033px** |
| Phone Overview height | 2,213px | **1,216px** |
| Uppercase labels / long text blocks | 0 / ≤ 2 | 0 / 0 |
| Detector findings per page | 1–4 | 1–3. Only the intended nav accent bar, the single typeface and one `nested-cards` on Action plan remain |

**Targeted checks that pass:**
- The sidebar stays on screen while scrolling.
- AI answers never shows "Not measured" next to visible data, and every row is 44px.
- Overview has 1 outline "Connect engine". Overall equals readiness on both scans and is labelled "Readiness only".
- Action plan columns line up to the pixel. Code blocks scroll inside their box.
- Phone rows show title plus status and gain.
- Keyboard: `j/k` move focus, `Enter` opens, `Esc` returns focus to the right row, and `g o` works.
- Site audit no longer invents a comparison number, and "Open fix" is hidden on passing layers.

## D1–D10 status

| Item | Status | Notes |
|---|---|---|
| D1 Visibility rules | **Partly** | Every view follows the rule except Outreach, because of old database rows (R2) |
| D2 Empty states and buttons | ✅ Fixed | |
| D3 Sticky sidebar | ✅ Fixed | |
| D4 Action plan gain and columns | **Partly** | Columns fixed. Gain bars are scaled per row, so they can't be compared (R3). Code text still touches the right border |
| D5 Phone tables | ✅ Fixed | |
| D6 Site audit rendering view | **Partly** | The invented target is gone. The meter uses an unlabelled hard-coded max of 600, so 5 words draws as a lone dot. Jargon remains in the check text ("Use SSR or static pre-rendering", "SPA shell markers") |
| D7 Trends and Outreach | Mostly fixed | Leftovers in R6 |
| D8 Drawer and table polish | Mostly fixed | The "Pipedrive ," gap is still there (R6) |
| D9 Accessibility and polish | Partly | Checkboxes; the icon-only phone "New scan" button has no accessible name (R5) |
| D10 Scan-complete screen | ✅ Fixed | Rebuilt with the new components and one primary. Duplicate tiles remain (R4) |

---

## Fix list

> **Update (7 Dec 2026):** R1, R2 and R3 were implemented and browser-verified by Claude. **Start at R4.**
>
> **R1:** `AnswersView.tsx`. Row IDs now come from the full answer list before filtering. Every engine filter and row opens the matching drawer, and `?item=` deep links work.
>
> **R2:**
> - **Database:** `sqlite.py` gained a `source` column (`answers` / `manual`). Placeholder-note rows count as unedited and are deleted. Edited rows from simulated scans are kept as `manual` with 0 citations, and switch back to `answers` if a real answer cites them.
> - **Model:** `models/outreach.py` adds the `source` field.
> - **Outreach board:** shows "Added manually", excludes manual rows from "Top source", and skips fetching outreach for the example scan.
> - **Tests:** the migration test was extended.
>
> **R3:** `ActionPlanSection.tsx` and `OverviewView.tsx` use one shared gain scale. spendsmate: +25/+20/+20/+15 draw 100/80/80/60%.

### R1. [P1] With an engine filter on, the answer drawer opens the wrong answer
- **Problem:** `frontend/src/components/hud/AnswersView.tsx`.
  - Row IDs are assigned **after** filtering by engine (`byEngine.map((probe, idx) => ({ id: \`probe-${idx}\` …}))`, ~l.84).
  - The drawer looks up the ID in the **unfiltered** list (`allProbes.find((_, idx) => \`probe-${idx}\` === selectedRowId)`, ~l.97).
  - **Reproduce:** on kova, filter to Perplexity and click "Lightweight CRM for startups…". The drawer shows "Best CRM under $50/month…".
  - `?item=` links break the same way.
- **Fix:** assign stable IDs from the full list first, then filter:
  ```ts
  const indexed = allProbes.map((probe, idx) => ({ id: `probe-${idx}`, index: idx, probe }));
  const byEngine = indexed.filter((r) => engineFilter === "all" || r.probe.engine === engineFilter);
  // rows = byEngine filtered by mention; selectedProbe = indexed.find(r => r.id === selectedRowId)?.probe
  ```
  Check every other place that builds `probe-${idx}`: LiveScanView, the Overview links and the Orbit focus.
- **Test:** for every engine filter and every row, the drawer's question matches the clicked row's question.

### R2. [P1] Outreach still shows targets that came from simulated answers
**Current rows in the owner's database:**

| Brand | Domain | Status | `last_scan_id` | Notes |
|---|---|---|---|---|
| spendsmate | g2.com | **pitched** | 7a15de0decc8 (demo scan) | empty |
| Kova CRM | g2.com | discovered | `''` | "Update status or add outreach notes to s…" (placeholder) |

The UI shows "g2.com · 4 citations · Pitched" and "Top source g2.com · 4×" for spendsmate, and "1 citation" for kova.

**Fix:**
1. **Migration** (`app/repositories/sqlite.py`, extend the existing clean-up ~l.169–180):
   - Treat a row as unedited if its `notes` is empty **or** equals the placeholder text.
   - Delete unedited rows that come from demo scans or have `last_scan_id = ''`.
   - Keep user-edited rows (status other than `discovered`, or real notes), but set `citation_count = 0` and a new `source = 'manual'` column.
   - The spendsmate "pitched" row may have been pitched by the owner, so **keep it** and relabel it.
2. **UI** (`OutreachBoard.tsx`):
   - Rows with `source = 'manual'` or `citation_count = 0` show "Added manually" instead of the Cited-in bar.
   - Leave those rows out of "Top source".
3. **Example scan:** skip `fetchOutreach` entirely when `report.id === "kova-sandbox"`, and never write outreach rows for the example scan.
- **Test:** after the migration, a demo-only brand lists no targets with citations. A user-edited row survives with "Added manually".

### R3. [P2] Gain bars can't be compared across rows
- **Problem:** `ActionPlanSection.tsx:547` (`const maxGain = Math.max(1, item.max_points)` inside the row map) and the gain column in Overview's Biggest wins each scale to their own row's maximum. On spendsmate, +25, +20, +20 and +15 all draw **full** bars.
- **Fix:**
  - Compute once, outside the map: `const maxGain = Math.max(1, ...items.map((i) => gainOf(i)))`.
  - Use the same value for every row, in both places.
  - Optional: sort by gain per minute of effort, and show the order.

### R4. [P2] Duplicate numbers when visibility is simulated
- **Scan-complete screen** (`LiveScanView.tsx`) and Overview on phone: "Overall (Readiness only) 23" sits next to "Site readiness 23".
- When visibility isn't measured, show **one** tile, "Site readiness 23/100 · Overall uses readiness only", plus the simulated "Mentioned in" tile. Don't show the same value twice.
- "1 of 3" and "2 of 4" are rendered in the code font with extra spacing, so they look like code. Use sans `tabular-nums`, and use the same format everywhere: "2 of 4" (Answers and Trends currently say "2/4").

### R5. [P2] Labelling and accessibility leftovers
- **"Simulated" appears 6 times on AI answers,** in two styles: amber sparkle on the first tile and neutral ⓘ on the others (`KpiTile.tsx` ~l.120), plus "You · Simulated" in the header.
  - Use **one** `StatusPill tone="simulated"` beside the page title, with a tooltip explaining what simulated means and how to connect an engine.
  - Drop the per-tile badges and the header suffix. Keep the badge in the drawer header.
  - Use the amber sparkle style everywhere.
- **The sidebar "Sim" dot** is explained only by a hover `title`. Add visible text "Simulated" (or "Demo") and an `aria-label`.
- **Phone "New scan" button** (`TopBar.tsx:258–269`) is icon-only below `sm` with no accessible name. Add `aria-label="New scan"`.
- **Checkboxes** on Action plan and Outreach are 16×16. Make the visible box 20px, and keep the 32×32 label hit area.
- **Example report:** "Schedule weekly scan" and "Compare (Growth plan)" are offered on it. Hide or disable them there, with a reason.
- **Fix links:** Overview "Fix →" and the drawer's "Fix this" open Action plan without targeting the fix. Pass `&item=<category>`, then expand and scroll to that row.

### R6. [P3] Polish
- **Contrast:** `#71717a` on `#f4f4f5` gives 4.4:1. This hits the robots table headers (Bot, Owner, Policy) and the count badges. Use `--text-2` there.
- **Drawer punctuation:** "Pipedrive ," gap. The `<mark>` has `px-0.5` (`AnswerDrawer.tsx` ~l.52–55). Use `px-0` with `box-decoration-clone` and a 1px inset shadow instead.
- **Partial highlights:** "**HubSpot** Starter" and "**Zoho** CRM". Match brand names, not the start of product names.
- **Question column:** clipped at `max-w-[360px]` (`AnswersView.tsx` ~l.155) inside a column about 490px wide. Remove the cap and use `min-w-0 truncate`.
- **Code font:** competitor names ("splitwise", "Pipedrive") appear as 28px code-font values in tiles. Switch to sans.
- **Top competitor tile:** reads "No change 4 mentions" (`delta: 0` passed, ~l.139). Pass no delta.
- **Site audit:**
  - Select the **worst** layer by default; it currently selects the passing "AI crawlers allowed".
  - The rendering meter needs a labelled scale ("5 words · target 300+"), or show the number alone.
  - Replace "SSR / static pre-rendering" and "SPA shell markers" with plain wording.
- **Expanded fix with no code** (Rendering) leaves the right half empty. Let the steps use the full width.
- **Trends (example scan):** the placeholder axis reads "Dec 1–Dec 7" while the report is dated Nov 27. Use relative labels or none.
- **Trends table** mixes a bold sans Overall column with a code-font Readiness column. Make both sans `tabular-nums`.
- **Code `<pre>`** text touches the right border. Add `pr-4`.
- **Orbit and 3D views** still use the old visual system:
  - `PromptSimulatorBar.tsx` has 10px code-font text and a filled "Probe" button.
  - The Orbit guide has a filled "Next" button.
  - 3D labels are clipped, and the 3D layer names differ from `LAYER_META` ("AI bots allowed in", "/llms.txt guide for AI").
  - Restyle them with the new tokens and `LAYER_META`.
- **Orbit fallback:** `Citation2DFallback.tsx` (shown without WebGL) still renders the old `AnswerCard`. Switch it to `AnswersTable` with the drawer, then delete `AnswerCard.tsx`.
- **Scan-complete screen:** the address bar changes to `tab=overview` while the screen still shows "Scan complete" (breadcrumb "Live scan"). Keep the URL on a `live` state until the user clicks "Open overview".

---

## From "good template" to "distinctive product" (needs the owner's approval before building)
The workspace is now calm, consistent and professional, but it still reads like a well-made analytics template. Three changes would make it look like AISEO and nothing else:

1. **"What AI crawlers see" as the signature view.**
   - Show the actual raw-HTML text a bot receives (first ~400 characters) next to the human view, with the missing H1, price and FAQ marked. Reuse the hero's X-ray lens (commit `ce372f2`).
   - Show a 320px thumbnail on Overview that opens full-size on Site audit's Rendering layer.
2. **Overview as a "next fix" loop.**
   - One hero card: "Publish /llms.txt · +15 · 10 min", with inline copyable code, a Verify button and a live score count-up.
   - Trends then marks each verified fix on the score line ("llms.txt verified +15").
   - Progress becomes the story, not a static score.
3. **An evidence matrix instead of AI answers number tiles.**
   - Questions as rows and engines as columns. Each cell holds brand dots (you green, competitors grey, with rank). Simulated cells are hatched. Clicking a cell opens the drawer.
   - It's compact, unique to this domain, and shows "simulated" in the data itself rather than through badges.

## Order
1. **R1**, a correctness bug.
2. **R2.**
3. **R3, R4.**
4. **R5.**
5. **R6.**
6. The three distinctive-product changes, only if the owner approves.

## Acceptance
- **R1:** the drawer always matches the clicked row under every filter.
- **R2:** the Outreach tab for demo-only brands shows no targets with citations, and user-edited rows are kept as "Added manually".
- **R3, R4:** gain bars compare across rows, and no tile repeats another tile's value.
- **R5:** "Simulated" appears once per page, plus once in the drawer.
- **Measurement re-run** (`shots/critB3/measure.mjs`): 0 contrast failures except the decorative "/", and 0 controls under 32px except checkbox glyphs inside 32px labels.
- **Re-critique:** 30/40 or higher.
