# AISEO workspace redesign spec: "calm analytics"

**For:** a coding agent working in this repository.
**Scope:** the logged-in workspace only (`frontend/src/app/workspace/page.tsx` and `frontend/src/components/hud/*`). The marketing site is out of scope, except where shared tokens change (see §2.3).

**Why this spec exists:** a two-part critique scored the workspace **19/40**. The full report is in `.impeccable/critique/2026-12-07T12-51-39Z__frontend-src-app-workspace-page-tsx.md`. The owner's complaint is "text everywhere".

The browser measurements behind the score:
- 7–9 font sizes per tab.
- Up to 16 all-caps code-font labels per tab.
- 47–48 text elements under 12px on AI Answers and Site Audit.
- No charts on 4 of 6 tabs.
- Badge text at about 2:1 contrast.
- Up to 37 controls under 32px tall per tab.

**Decisions already made by the owner:**
1. **Priority:** the app layout and tables come first.
2. **Tone:** "calm analytics" in the spirit of Linear or Vercel. One sans font, sentence-case labels, data in tables, colour only for status and "you", code font only for code, URLs and numbers.
3. **Output:** this spec. Implement it in the phases in §8.

The rules in `docs/IMPROVEMENT_PLAN.md` §0 still apply:
- Preserve the owner's uncommitted work.
- Preview builds go to `.next-preview`. **Start the server in the same command as the build**, because something on this machine deletes that folder shortly after a build.
- Respect reduced motion.
- No demo data by default.
- `frameloop="demand"`, plus `invalidate()`, for 3D.

---

## 1. Design principles (apply to every screen)

1. **Show the data, then label it.** Every number gets a visual form: a meter, an inline bar, a delta, a sparkline or a status pill. Sentences explain only when someone asks (tooltip, drawer or expand).
2. **One page template.** Every tab has the same anatomy: page header (title plus a strip of key numbers), then a toolbar (filters), then content (table or grid), then a drawer for details. Nothing else at the top of the page.
3. **Tables before cards.** Anything that's a list of similar things (answers, layers, fixes, sources, scans) is a table with 44px rows. Click a row to open a drawer.
4. **Colour means something.** Green = you, success, or the primary action. Red/amber/neutral = status. Competitors are neutral grey. No decorative tints.
5. **One primary action per view.** The only filled green button on any screen is that view's main action.
6. **Code font only for code, URLs, robots.txt user-agents and key numbers.** No all-caps code-font labels anywhere in the app.
7. **No duplicate facts.** A number appears once per screen. Every view reads it from the same source.

---

## 2. Foundations

### 2.1 Type scale (`tailwind.config.ts`)
Replace the arbitrary `text-[10px]`/`text-[11px]`/`text-[13px]`/`text-[15px]`… sizes in `components/hud/*` with named steps, and use **only** these in the workspace.

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `text-caption` | 12 / 16 | 500 | Column headers, labels on number tiles, help text (colour `muted`) |
| `text-body-sm` | 13 / 20 | 400 | Table cells, secondary text |
| `text-body` | 14 / 20 | 400 | Default text, row titles (500) |
| `text-title-sm` | 16 / 24 | 600 | Card and drawer section titles |
| `text-title` | 20 / 28 | 600 | Page title (one per page) |
| `text-kpi` | 28 / 32 | 600, `tabular-nums` | Values in number tiles |
| `text-hero` | 40 / 44 | 600, `tabular-nums` | The one main score on Overview |

**Rules:**
- **No text under 12px** in the workspace. Fix the 47–48 instances.
- **Labels are sentence case:** "Site readiness", not "SITE READINESS". Delete the `uppercase tracking-*` classes from `components/hud/*`.
- **Fonts:**
  - Instrument Sans everywhere.
  - IBM Plex Mono only for code blocks, URLs, user-agents and key numbers.
  - Newsreader (serif) is **not used in the workspace**, including the brand title on Overview and the "Action plan —" heading.
- **Numbers:** always use `tabular-nums`.

### 2.2 Spacing, radius, elevation
- 4px base grid.
- **Page padding:** 24px desktop, 16px phone. **Section gap:** 24px. **Card padding:** 16px (20px for number tiles).
- **Table rows:** 44px tall, 12px horizontal cell padding.
- **Radius:** `control` 6px (inputs, badges), `btn` 8px, `card` 10px. Drop `panel` (14px) inside the workspace.
- **No cards inside cards.** Inner groups use a divider or a `surface-2` background, never a second border-and-shadow card. This fixes the detector's `nested-cards` finding.
- **Shadows:** only on overlays (drawer, popover, dropdown, toast, modal), using `shadow-quiet-lg`. Cards on the page have a 1px border and no shadow.

### 2.3 Colour (`globals.css`, contrast-safe)
Add **status text and fill colours** so coloured text meets 4.5:1. Keep the existing tokens for fills and borders.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--accent-solid` | `#047857` | `#10B981` | **Filled primary buttons.** White on #047857 is 5.5:1 (today's #059669 is 3.8:1). In dark mode use `--accent-fg` text |
| `--accent-ink` | `#047857` | `#34D399` | Green text and links on light surfaces |
| `--success-ink` | `#047857` | `#34D399` | Pass and positive-change text |
| `--warning-ink` | `#B45309` | `#FBBF24` | Warning text (today's amber is 2:1) |
| `--error-ink` | `#B91C1C` | `#F87171` | Critical and negative-change text |
| `--success-subtle` / `--warning-subtle` / `--error-subtle` | 8% tints of `--success`/`--warning`/`--error` (`color-mix`) | 14% tints | Badge backgrounds |
| `--neutral-subtle` | `#F4F4F5` | `#1C1F1C` | Neutral badges, selected row |
| `--competitor` | `#A1A1AA` | `#52525B` | Competitor bars and heatmap cells |

**Rules:**
- **Badge** = `*-subtle` background plus `*-ink` text. Never `--warning` or `--success` as the text colour.
- **Selected row or card** = `--neutral-subtle` background plus a 2px `--accent` left border. **Never a green fill.** Today the selected Site Audit card is green even when it's CRITICAL.
- **Heatmap:** your column uses the existing `--heat-*` greens. Competitor columns use a grey ramp built from `--competitor` (100% / 60% / 30%).
- **Status always has an icon next to it** (✓ / ! / ✕), never colour alone.
- **Shared tokens:** the marketing site uses the same tokens. Adding new tokens is safe, but **do not change `--accent`** itself. Check that the homepage still looks the same.

### 2.4 Icons and logos
- **Library:** lucide only, 16px in tables, 20px in the sidebar.
- **Engine logos:** add small SVG marks for Gemini, Perplexity and OpenAI to `components/hud/EngineLogo.tsx`, and use them wherever an engine name appears.
- **Site icons** for domains: keep the gstatic favicon service. Fall back to a letter avatar on error (a fake brand currently returns 404).

---

## 3. App shell (`workspace/page.tsx`, `TopBar.tsx`, `LeftRail.tsx`)

```
┌──────────────┬─────────────────────────────────────────────────────────────┐
│ ◉ spendsmate▾│ spendsmate.com / Overview   Scan: Dec 7 ▾  ◐ Simulated  ⌘K  Export ▾  [ New scan ] │
│   spendsmate │─────────────────────────────────────────────────────────────│
│   .com       │                                                             │
│              │   Page header: title + number strip                         │
│ MONITOR      │   Toolbar: filters                                          │
│ ▣ Overview   │   Content: table / grid                                     │
│ ◎ AI answers │                                                             │
│ ↗ Trends     │                                                ┌──────────┤
│              │                                                │  Drawer  │
│ IMPROVE      │                                                │  480px   │
│ ▤ Site audit │                                                │          │
│ ✓ Action plan 4                                               │          │
│ ✉ Outreach  2│                                                └──────────┤
│              │                                                             │
│ ─────────── │                                                             │
│ Engines      │                                                             │
│ ● Gemini  sim│                                                             │
│ ○ Perplexity │                                                             │
│ ○ OpenAI     │                                                             │
│ ─────────── │                                                             │
│ ☺ Sign in    │                                                             │
└──────────────┴─────────────────────────────────────────────────────────────┘
```

### 3.1 Sidebar (new `components/hud/AppSidebar.tsx`; replaces the tabs in `TopBar` and all of `LeftRail`)
- **Width:** 232px, on every tab. It collapses to a 56px icon rail (state kept in `localStorage`, wrapped in try/catch) with a `[` shortcut.
- **Project switcher (top):**
  - Shows the site icon, brand name and domain.
  - A click opens a popover with the **scan history** for that brand: the date (e.g. "Dec 7, 2026 · 11:23"), the overall score and a SIMULATED dot. It also lists the other brands.
  - This replaces the rail's "SCANS" list, which currently shows "spendsmate 20" twice with no dates.
- **Navigation:** two groups with small caption headings ("Monitor", "Improve"; sentence case, 12px, muted).
  - Items are 36px tall, with an icon and a label.
  - The active item uses the `--neutral-subtle` background and a 2px accent bar.
  - Count badges: Action plan shows open fixes; Outreach shows targets not yet pitched.
- **Engines block (bottom):**
  - One row per engine: logo, name, and a status of ● connected / ◐ simulated / ○ not connected.
  - Clicking a row that isn't connected opens the scan modal's "Override API keys" section, or a settings popover.
  - This becomes the single place that explains "simulated".
- **Account row:** sign in, or avatar plus plan badge.
- **Remove from the workspace:**
  - `LeftRail`'s "EXECUTIVE SCORE" block, engine filter and "AUDIT SUMMARY". Engine filtering moves into the AI Answers toolbar; scores live in the page headers.
  - The 2D/3D toggle from the top bar. It becomes a per-page view switch (§4.2, §4.3).

### 3.2 Top bar (`TopBar.tsx`, 48px)
**Left to right:**
1. Breadcrumb `spendsmate.com / Overview`.
2. Scan date select ("Dec 7 · latest" ▾).
3. A `Simulated` or `Example report` badge (neutral-subtle with warning-ink text, and a tooltip explaining it).
4. Spacer.
5. ⌘K search button.
6. `Export ▾` (PDF, Markdown, Share link).
7. **One** primary `New scan` button.

**Remove:**
- The separate example-report banner row. Fold it into the badge's tooltip and add a "Run your own" link.
- The extra green "Run your own audit" button.
- The outline "New Scan" button inside the Overview header.

### 3.3 Phone (<768px)
- The sidebar becomes a bottom tab bar with **visible labels**. Overview, Answers, Audit and Plan are tabs; "More" opens a sheet with Outreach, Trends, Engines and Account.
- The top bar keeps the breadcrumb title and a `New scan` icon button.
- **No two-row top bar.** No tab bar of icons without labels.

---

## 4. Page templates

Every page uses `components/hud/PageHeader.tsx`:

```tsx
<PageHeader
  title="AI answers"                      // text-title, no "— brand" suffix, no eyebrow
  kpis={[{label, value, delta?, spark?, status?}]}   // 0–4 KpiTiles in one row
  actions={<...secondary buttons only...>}
/>
```

**Delete every eyebrow + H1 + explanatory sentence trio.** That includes:
- "OFF-SITE CITATION SEEDING CRM / Citation Outreach — spendsmate / Third-party URLs…"
- "TECHNICAL AI-READINESS CHECKLIST / 5-Layer Site Audit — How AI Crawlers Read Your Website / Select any layer…"
- "MULTI-ENGINE & HISTORICAL TRACKING / Engine Parity & Visibility Trends — … / Compare performance…"

If an explanation is needed, put it in an `ⓘ` tooltip next to the title.

### 4.1 Overview (`OverviewView.tsx`)
**Grid:** 12 columns, 24px gaps.

1. **Number strip (4 tiles):**
   - **Overall:** `text-hero` with an 8px progress ring. No second ring for readiness.
   - **Site readiness:** a horizontal meter out of 100, plus a delta.
   - **Mentioned in:** "2 of 4 answers", plus a sparkline across scans.
   - **Share-of-voice rank:** "#2 of 4".

   When visibility is simulated, tiles 3 and 4 show the **designed empty state** (§5.4) in tile form: a dashed outline, "Not measured", and a `Connect engine` link. They never show "0" or "—".

2. **Row 2, left, 8 columns: "Biggest wins".** The current "Do this next" cards become a **table**:
   - Columns: fix title (14/500), effort pill, gain as an inline bar plus "+11", and a `Fix →` row action (link).
   - Show the top 3 plus "View all 4 in Action plan".
3. **Row 2, right, 4 columns: Share of voice.** Horizontal bars. Your bar uses `--accent`, competitors use `--competitor`, and the value and % sit at the end of each bar.
4. **Row 3, 12 columns: "Who AI recommends".** Keep `PromptBrandGrid`.
   - Recolour it as in §2.3.
   - Hovering a cell shows the excerpt where that brand appears, in a popover.
   - On phones it scrolls sideways with a fade on the right edge.
5. **Row 4: Site readiness by area.** Keep the `ScoreBreakdown` rows, with two changes:
   - **Bars:** each bar shows the earned part (green) **and** the lost part (`--error-subtle`) as one stacked bar 100% wide. Today it's an empty pink bar.
   - **Text:** names come from `LAYER_META`, and each row has one line of detail.

**Remove from Overview:**
- The "ACTIVE BRAND AUDIT" eyebrow.
- The serif brand title (the breadcrumb already names the brand).
- The "DO THIS NEXT" and "DETAILS" eyebrows. Use 16px section titles instead.
- Repeated "Why your score is…" text.

### 4.2 AI answers (`AnswerCard.tsx` → new `AnswersTable.tsx`, plus `AnswerDrawer.tsx`; retire the always-open `NodeInspectorDrawer` column)
- **Header numbers:** Mentioned in (2/4), Average rank when mentioned (#1.0), Top competitor ("splitwise · 4 mentions"), Sources cited (6).
- **Toolbar (one row):**
  - A segmented control `All 4 · Mentioned 2 · Not mentioned 2`.
  - Engine filter chips with logos.
  - A view switch `Table | Orbit` on the right. The 3D Answer Orbit lives behind this switch.
- **Table columns:**

  | Column | Content |
  |---|---|
  | Question | 14/500, one line, truncated |
  | Engine | Logo |
  | You | `#1` success pill, or `Not mentioned` error pill |
  | Recommended instead | Up to 3 site icons with names, "+2" |
  | Sources | Stack of site icons with a count |
  | | Chevron |

- **Row click opens the drawer** (480px, from the right, `Esc` closes):
  - The question, then the **answer rendered like a chat reply**: engine logo, plain paragraphs, brand names highlighted (yours `accent-ink` on `success-subtle`, competitors `neutral-subtle`), and citations as numbered footnotes `[1]` with a source list below.
  - **One insight callout:** "Why you were left out", e.g. "Competitors are cited from g2.com and reddit.com; you have no presence there."
  - Buttons: "Fix this" (opens the matching Action plan item) and "Add source to outreach".
  - **Delete from the UI:**
    - The "What it searched for" row when it equals the question.
    - The "KEY EXCERPT" label.
    - The literal "[GEMINI DEMO]" prefix: strip it in the API or the UI. Simulated answers get a small `Simulated` badge in the drawer header instead.

### 4.3 Site audit (`SiteXRayChecklist.tsx`, `XRayInspectorPanel.tsx`)
**Layout:** a list with a detail panel (list 5 columns, detail 7 columns), with a view switch `List | 3D` (the `SiteXRayStack` scene).

- **List rows (56px):** layer icon, **plain name from `LAYER_META`**, an inline score bar `13/20`, and a status pill with an icon. Use the selected-row style from §2.3.
- **Remove:** the "01 // GATEKEEPER" eyebrows, the `01–05` button strip, and the extra status icon. Show status once.
- **Detail panel:**
  1. Title, status and score, plus one line saying what this check measures and why it matters.
  2. **"What AI crawlers see":** the layer-specific evidence. Each layer's display:

     | Layer | What to show |
     |---|---|
     | **Rendering** | Two horizontal bars: raw-HTML words against rendered words ("5 vs 2,180 words"), with the H1 and price shown as ✓/✕ chips. This is the product's signature view, so make it the most visual thing on the page |
     | **Crawlers** | A real table of bot names, ✓/✕ icons and an "Allowed" / "Blocked" / "Default (allowed)" text column. No 10px all-caps cells |
     | **Schema** | The detected `@type` chips, plus the missing recommended types as ghost chips |
     | **llms.txt** | Present or missing, the file size, and the first lines in a code block |
     | **Content** | Question headings %, table count, FAQ count, each as a small meter |

  3. **One** button: `Open fix in action plan`.

### 4.4 Action plan (`ActionPlanSection.tsx`, `FixesStudio.tsx`)
**Header:** a **projected score meter**. A large ring with the current score in green and the projected gain as a ghosted arc, labelled "52 → 78 if you ship all 4". Next to it are the numbers: Fixes 0/4 verified, Time "~1 day", and Readiness gain "+65".

**The "What-if simulator" goes away.** Each fix row has a "Planned" checkbox, and ticking it updates the projection live. That leaves one control per meaning:

| Control | Meaning |
|---|---|
| **Planned** checkbox | Counts toward the projection only |
| **Status** pill | Fix status: To do / Shipped / Verified |
| **Verify** button | Rechecks the live site to confirm the fix |

Today a row has a checkbox and Verify with no clue which one counts.

**The fix list**, Linear-style. Rows are 52px and collapsed by default.

| Column | Content |
|---|---|
| Status icon | To do / Shipped / Verified |
| Title | |
| Effort pill | |
| Gain | "+11" with an inline bar |
| Row actions | `Verify` and `Copy code` appear on hover (always visible on touch) |

**Expanded row:**
- **Left:** steps as a numbered list.
- **Right:** the code panel, with a tab per file (`llms.txt | robots.txt | JSON-LD`) and copy and download buttons. The code panel fits its content, so no fixed equal heights.

**Remove the separate "All generated files" section.** Use one "Download all (.zip)" button in the header actions instead. Today every file is shown twice.

**Verify feedback:**
1. The button shows a spinner.
2. On success, a toast says "llms.txt found · +15 readiness".
3. The row's status morphs to Verified, with a 1s `success-subtle` highlight.
4. The header ring counts up.
5. On failure, one specific line appears under the row, e.g. "robots.txt still blocks GPTBot".

### 4.5 Outreach (`OutreachBoard.tsx`)
**Header numbers:** Targets, Pitched, Featured, and Top source ("g2.com · cited 4×").

**Toolbar:**
- Segmented status filter with counts.
- A source-type dropdown, replacing the 5 chips.
- Search.
- An "Add target" button that opens a small popover with URL and note fields. This replaces the two inputs that are always on screen.

**Table:**

| Column | Content |
|---|---|
| Checkbox | For bulk selection |
| Source | Site icon, domain, page title, and an external link on hover |
| Type | Pill |
| Cited in | "4 answers" with an inline bar |
| Status | Pill; click to change via a menu, with undo in a toast |
| Note | Shows on hover or expand |
| Actions | `Copy pitch` |

**Bulk bar:** select rows to show "Mark as pitched / Ignore / Export CSV".

**Empty state:** see §5.4. It says why the list is empty (simulated answers create no targets) and links to "Connect an engine".

**Rules:**
- **Filter out** the brand's own domain and simulated citations. This is round-3 item R3 in `docs/QA_REVIEW_2026-12-07_round3.md`.
- **Plurals:** "1 citation" and "4 citations", never "citation(s)".

### 4.6 Trends (`TrendsView.tsx`)
- **Header numbers:** Overall, Readiness, Mention rate and Share-of-voice rank, each with a change since the first scan in the range and a sparkline.
- **Chart:**
  - A line chart of **only the series that have data**.
  - 11px muted axis labels in the sans font, not the 15px code font.
  - A hover crosshair with a tooltip listing every value at that date.
  - Scan points you can click to open that scan.
  - The target line is optional and off by default.
  - The legend lists only the drawn series.
- **Engine comparison:** one row of engine pills ("Gemini 2/4 · Perplexity Connect · OpenAI Connect"), not boxes.
- **Scan table:** dates formatted "Dec 7, 2026 11:23". The mode column shows a `Simulated` badge or nothing (never "demo"). Visibility shows "Not measured" in muted text (never −1 or "—").
- **Empty state when there are fewer than 2 scans,** or every scan has the same values:
  - A faded chart preview plus "Trends appear after your second scan".
  - A `Schedule weekly scan` toggle that uses the existing `/schedules` API.

---

## 5. Shared components to create (in `components/hud/ui/`)

| Component | Spec |
|---|---|
| `KpiTile` | label (caption, muted), value (`text-kpi` tabular), optional delta (▲ success-ink / ▼ error-ink / "No change" muted; never "▲ 0"), optional 64×20 sparkline, optional `status` (adds an icon), optional `empty` (dashed outline + CTA). Count-up 400ms on first mount only |
| `Meter` | horizontal bar 6px tall, earned + lost segments, optional label/value at end, `role="meter"` with aria values |
| `ScoreRing` | single ring, optional ghost arc for projection, value centered, `role="img"` with `aria-label="Overall score 52 of 100"` |
| `DataTable` | sticky header (caption style), 44px rows, hover row bg, selected row style (§2.3), keyboard focus ring, `j/k` move, `Enter` opens drawer, empty state slot, skeleton rows while loading, horizontal scroll with right fade on phone |
| `StatusPill` | variants success / warning / error / neutral / simulated; subtle bg + ink text + 12px icon; min height 22px, text 12px |
| `Drawer` | 480px (100% on phone as bottom sheet), slide 240ms ease-out, focus trap, `Esc` closes, URL param `?item=` so it's linkable |
| `EmptyState` | ghost preview (the real component at 20% opacity with sample data, `aria-hidden`), one-line title, one-line body, one primary CTA, optional engine logos |
| `Toast` | bottom-right, 4s, optional `Undo`; for copy, verify, status change, export |
| `Segmented` | for filters with counts; 32px tall |
| `EngineLogo`, `SiteIcon` | as §2.4 |
| `Skeleton` | shimmer-free pulse (respect reduced motion: static) shaped like tiles/rows; replaces "Loading workspace..." text |

**Single source of truth (do this before the page work, because the tables depend on it):** create `frontend/src/lib/layers.ts`.

```ts
export const LAYER_META = {
  crawlers:  { name: "AI crawlers allowed",   short: "Crawlers",  icon: Bot,        max: 20, describe: "Whether robots.txt lets AI search bots read your site." },
  rendering: { name: "Readable without JavaScript", short: "Rendering", icon: Code2, max: 25, describe: "How much of your page exists in the raw HTML AI bots fetch." },
  schema:    { name: "Structured data",       short: "Schema",    icon: Braces,     max: 20, describe: "JSON-LD that tells AI what your product, price and company are." },
  llms:      { name: "llms.txt guide",        short: "llms.txt",  icon: FileText,   max: 15, describe: "A plain-text guide to your site written for AI." },
  content:   { name: "Answer-ready content",  short: "Content",   icon: ListChecks, max: 20, describe: "Question headings, comparisons and FAQs AI can quote." },
} as const;
export const severity = (earned: number, max: number) => earned === 0 ? "error" : earned < max ? "warning" : "success";
```

**Rules:**
- Every view uses `LAYER_META` and `severity()`. That includes Overview, Site audit, Action plan, the 3D stack labels and the hero X-ray (if the names match there).
- The fix gain shown on cards and in the projection comes from **one** function in `lib/` that reads the action plan API.
- Visibility status (measured, simulated, not configured) comes **only** from `report.visibility.mode` / `visibility_score`, never from whether a key is configured.

**Copy changes to plain language:**

| Old text | New text |
|---|---|
| "Raw SSR HTML vs JS Shell" | "Readable without JavaScript" |
| "JS shell trap" | "Content needs JavaScript" |
| "RAG BLOCKS" | "Answer-ready content" |
| "Knowledge Graph" | "Structured data" |
| "BRAND NODE" | (the brand name) |
| "EXECUTIVE SCORE" | "Overall" |
| "win consensus" | "get cited" |
| "Citation seeding CRM" | "Outreach" |

---

## 6. Interaction and keyboard

| Shortcut | Action |
|---|---|
| `g o` / `g a` / `g t` / `g s` / `g p` / `g r` | Go to Overview / AI answers / Trends / Site audit / Action plan (plan) / Outreach (reach) |
| `j` / `k` | Next / previous row |
| `Enter` / `Esc` | Open / close drawer |
| `v` | Verify the focused fix |
| `c` | Copy the focused fix's code |
| `n` | New scan |
| `[` | Collapse the sidebar |
| `?` | Shortcut sheet |

List every shortcut in the ⌘K palette (`CommandBar.tsx`) next to its command. Shortcuts are ignored while typing in an input.

**Other interactions:**
- **Hover previews:** a heatmap cell shows the excerpt, a source icon shows how many answers cite it, and a sparkline shows the value per scan.
- **Optimistic updates** with rollback and an error toast for: Outreach status changes, the Planned checkbox and fix status.
- **Undo** in a toast for Outreach status changes and "Ignore".
- **Click targets:**
  - Every interactive control is at least 32px tall on desktop and at least 40px on touch. That includes the sidebar items, segmented controls and row actions.
  - Inline text links get padding so their hit area is at least 32px.

---

## 7. Motion (all disabled under `prefers-reduced-motion`; the store already tracks it)

| Moment | Motion |
|---|---|
| First load | Number tiles count up (400ms), the ring draws in (600ms), table rows fade in with a stagger (20ms per row, max 10 rows) |
| Tab switch | 120ms crossfade of the content area. Remove `animate-rise` on every switch |
| Drawer | Slides in over 240ms, with a 120ms backdrop fade on phones |
| Verify success | The row highlights, the status icon morphs, and the header ring and number count up |
| Projection change | The ghost arc animates over 300ms |
| Skeleton → content | 150ms fade |

**Never:** bounce or elastic easing, motion that loops forever on a data screen, or delays longer than 600ms before content shows.

---

## 8. Phases

Each phase ends with a preview build, browser checks at 1440×900 and 390×844 (light and dark), and the phase's acceptance criteria. Commit each phase separately, and **don't commit the owner's unrelated uncommitted files.**

| Phase | Work | Files |
|---|---|---|
| **0. Foundations** | Type scale tokens, colour tokens (§2.3), `LAYER_META` and `severity()`, shared gain function, and the shared components from §5 | `tailwind.config.ts`, `globals.css`, `lib/layers.ts`, `components/hud/ui/*` |
| **1. Shell** | `AppSidebar` and the slimmed `TopBar`. Remove `LeftRail` and the example banner row. Phone bottom tab bar | `workspace/page.tsx`, `TopBar.tsx`, `AppSidebar.tsx`, delete `LeftRail.tsx` usage |
| **2. AI answers** | `AnswersTable` + `AnswerDrawer`, toolbar, Table/Orbit switch | `AnswerCard.tsx` → `AnswersTable.tsx`, `AnswerDrawer.tsx`, `NodeInspectorDrawer.tsx` |
| **3. Site audit** | List and detail panel, the "What AI crawlers see" evidence per layer, List/3D switch | `SiteXRayChecklist.tsx`, `XRayInspectorPanel.tsx` |
| **4. Action plan** | Projected-score header, Linear-style fix list, code tabs, Verify feedback, remove the duplicate files section and the simulator | `ActionPlanSection.tsx`, `FixesStudio.tsx` |
| **5. Overview** | Number strip, Biggest wins table, share of voice, recoloured heatmap, stacked readiness bars | `OverviewView.tsx`, `ScoreBreakdown.tsx`, `ShareOfVoice.tsx`, `PromptBrandGrid.tsx` |
| **6. Outreach + Trends** | Tables, bulk actions, chart cleanup, empty states | `OutreachBoard.tsx`, `TrendsView.tsx` |
| **7. Keyboard + motion + polish** | §6 and §7, the ⌘K shortcut list, skeletons, toasts | `CommandBar.tsx`, all of the above |

---

## 9. Acceptance criteria (measured in the browser, per tab, at 1440×900)

The baselines come from the critique's browser measurements of the current build.

| Metric | Now (worst tab) | Target |
|---|---|---|
| Distinct font sizes | 9 | ≤ 6 |
| Font families | 3 | 2 (sans + mono for code/numbers) |
| All-caps tracked labels | 16 | 0 |
| Text elements < 12px | 48 | 0 |
| Text blocks > 20 words above the fold | 6 | ≤ 1 |
| Visible text below 4.5:1 contrast | 34 | 0 (decorative separators excepted) |
| Controls < 32px tall | 37 | 0 on desktop |
| Tabs with no chart or meter | 4 of 6 | 0 |
| Filled primary buttons visible at once | 3 | 1 |
| Same number shown twice on one screen | yes | no |
| Action plan page height (kova example) | 3,134px | ≤ 1,600px with rows collapsed |
| AI answers page height | 2,203px | ≤ 1,000px (table) |

**Also required:**
- **Consistency:** each layer has one name, severity and score in every view (check spendsmate and `?scan=kova-sandbox`). Fix gains match between rows and the projection. Visibility status matches across Overview, AI answers, Trends and the sidebar.
- **Keyboard:** every row-based page works with `j/k/Enter/Esc`. The drawer traps focus and returns it to the row on close.
- **Phone:** bottom tab bar with labels. No horizontal page scroll; tables scroll inside their container with an edge fade.
- **Themes:** light and dark both pass contrast.
- **Behaviour kept:** URL state (`scan`, `tab`, plus `item` for drawers), the example-scan behaviour, the `?url=` → prefilled scan modal, and the 3D scenes behind their view switches.
- **Clean run:** no console errors. `npx tsc --noEmit` is clean. `pytest` passes; there are no backend changes except stripping the "[GEMINI DEMO]" prefix if done in the API.
- **Re-critique:** re-run the design critique on `frontend/src/app/workspace/page.tsx`. The target is **28/40 or more** (the "Good" band), from 19/40 today.
