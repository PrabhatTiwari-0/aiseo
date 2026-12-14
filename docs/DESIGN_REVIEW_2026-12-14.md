# OpticGEO: product and information design review

**Date:** 2026-12-14
**For:** the owner (decisions) and Antigravity (implementation, section 5)
**How it was checked:** current code (`d30cb08` plus uncommitted deploy work) built in production mode and run against a copy of the database. Every screen was captured at 1440px and 390px: home, why-geo, pricing, signup, the six workspace tabs on the example report, a real signed-in scan, settings, and a public scorecard. Words, tables, charts and long paragraphs were counted per screen. No screen scrolls sideways at either width.

---

## 1. What OpticGEO is

People increasingly ask ChatGPT, Perplexity or Gemini "what's the best X for Y?" instead of searching Google. The assistant answers with a shortlist of 3–5 names. If a company isn't on that shortlist, the buyer never sees it, and nothing in Google Search Console shows the loss.

OpticGEO answers three questions for a company:

1. **Can AI assistants read my site?** (site readiness)
2. **Do they recommend me when buyers ask?** (AI visibility)
3. **What exactly do I fix, and did the fix work?** (action plan and verification)

It is aimed at SaaS founders, marketing teams and GEO agencies. Its angle against Otterly, Peec, Profound, Semrush and Ahrefs: they show a chart of mentions; OpticGEO gives a to-do list that fixes the cause and re-checks it live.

## 2. How it works

```text
URL + brand (+ competitors, buyer questions)
        │
        ├── 1. Site readiness audit (no AI, deterministic, 100 points)
        │       AI crawlers allowed (robots.txt, 8 search bots, weighted) ..... 20
        │       Readable without JavaScript (raw HTML vs rendered) ............ 25
        │       Structured data (JSON-LD: Organization, Product, FAQ) ......... 20
        │       /llms.txt guide .............................................. 5
        │       Answer-ready content (question headings, pricing, facts) ..... 30
        │
        ├── 2. AI visibility (asks the buyer questions to real AI engines)
        │       Gemini (Free+), Perplexity (Starter+), OpenAI search (Growth+)
        │       For each answer: were you mentioned, at what rank, which
        │       competitors were named, which sources were cited, sentiment.
        │       No API key → answers are simulated and labelled "Simulated".
        │
        ├── 3. Overall score = 45% readiness + 55% visibility
        │       (readiness only while visibility is simulated)
        │
        ├── 4. Action plan: each gap becomes a fix with effort, points gained,
        │       copy-paste code (llms.txt, JSON-LD, robots.txt, rewrites),
        │       and a "Verify" button that re-checks the live site.
        │
        ├── 5. Outreach: the sites AI cites (G2, Reddit, review sites) become a
        │       pitch list, because AI repeats what those sources say.
        │
        └── 6. Trends, scheduled re-scans, Markdown/PDF reports, public scorecard
```

The homepage **quick check** is step 1 only, with no AI calls: free, about 3–5 seconds, nothing saved.

---

## 3. Honest verdict

**The visual design is good, and better than most pre-launch products.** The palette is calm, there's one green accent, the type is confident, and the layout is consistent. Simulated data is labelled honestly. Tables are already used where they matter most: the answers matrix, the action plan, crawler access and the pricing comparison. The **Action plan** is the best screen in the product, because it turns a diagnosis into a ranked to-do list with effort and payoff.

The workspace doesn't actually have too much text; the busiest tab has about 200 words. The "text-heavy" feeling comes from three other problems.

### 3.1 The same number appears too many times, under different names

On the example report, readiness **69** appears as "Site readiness 69/100" with a ring, then "Overall uses readiness only" (so Overall is also 69), then "Overall (Readiness only) 69/100" on Trends, then "69 now" with a ring and "69 → 100" on the Action plan. Mention rate appears as "Mentioned in 2 of 4" on Overview, AI answers and Trends.

When every tab opens with the same tiles, people stop reading tiles. And two names for one number ("Overall" vs "Site readiness") makes people wonder which one counts.

### 3.2 The example report hides the best features

The example report is the main demo: it's linked from the nav, the homepage and the footer. In it, **Outreach is empty** ("No outreach targets yet"), and **Trends shows an empty chart with a flat placeholder line**. These two features are what make OpticGEO a workflow rather than a one-off audit, and the demo shows neither.

### 3.3 The shareable page is thin, and currently misleading

The public scorecard (`/r/<id>`) is meant to be how the product spreads ("we scanned 50 SaaS sites…"). Today it shows:
- **Overall 70** next to **Site readiness 70**: the same number twice;
- **"AI visibility: Readiness only"**, which a stranger won't understand;
- **"Gemini · Mentioned" in green, even when that answer was simulated.** This is a bug: the public endpoint ignores whether answers were simulated ([routes.py:853-855](../app/api/routes.py#L853-L855)). A prospect could be shown a fake positive result on a public link. It breaks the owner rule that simulated answers are always labelled.

It also has no breakdown and no fixes, so nothing makes a visitor want to run their own scan.

### 3.4 Smaller issues

- **Data we collect but never show:** answer `sentiment` (positive, neutral, negative) and `web_search_queries` (what the AI searched before answering). The second is valuable: it tells a customer which phrases to write content for.
- **Competitors are the hook but have no screen.** The homepage headline is "Know why AI engines cite your *competitors*", but the workspace only shows one "Top competitor" tile.
- **Content gaps are written as one long sentence:** "Gaps: few question-style headings; pricing or concise answers missing; few quotable stats or citations." That is four pass/fail checks squeezed into a line of prose.
- **AI answers has three view modes** (Grid, Table, Orbit). Orbit is a 3D decoration; nobody needs a third way to see four rows.
- **The question × engine matrix doesn't fit on a phone.** At 390px the questions are cut off ("Best CRM under…") and the engine columns scroll inside the table.
- **"Simulated" badges are everywhere:** 7 on the example Overview alone. One clear page-level notice does the job better than a badge on every tile.
- **Monospace is used as decoration:** pricing table values ("1 brand", "Up to 3"), footer headings, "MOST POPULAR", scorecard labels. Keep monospace for code, URLs and measurements.
- **Action plan:** the "Plan" column of pre-ticked checkboxes has no explanation, and each row shows both a "To do" status and a "Verify" button.
- **Settings:** shows plan limits but not usage (only a sentence, "1 of 5 monthly scans used"). Buttons are Title Case ("Upgrade To Starter") while the rest of the app uses sentence case.

---

## 4. How to show each piece of information

### 4.1 Rules for choosing a form

| If the information is… | Show it as | Never as |
|---|---|---|
| One number that matters | A big number **with context**: out of what, and the change since the last scan | A number on its own, or the same number on several tabs |
| A total made of parts (score = 5 areas) | One row per part with a bar: earned / max, plus the reason in a short phrase | A paragraph |
| Several items that share the same attributes (fixes, sources, competitors, bots) | A **table**; on phones, a stacked list with the same fields | Cards with free text |
| Pass/fail checks | A **checklist**: ✓/✗ icon, item name, count or value | A sentence joined with semicolons |
| A value across questions × engines | A **matrix** on desktop; on phones, one card per question with engine chips | A matrix squeezed to 390px |
| Change over time | A **line chart, only with 3+ points**; with fewer, a "baseline set" card | An empty chart with a fake line |
| Evidence (what the AI actually said) | **Quoted text**, with your brand and competitors highlighted and sources as chips; cut to 60–80 words with "Read full answer" | A summary of it |
| Instructions (how to fix) | **Text, structured:** 1 sentence of why, numbered steps, a code block with Copy, then a Verify button | A wall of prose |
| Concepts (what GEO is, why it matters) | Text, on `/why-geo` and in (i) tooltips, **not** in the workspace | Paragraphs on working screens |
| Status that applies to the whole page (simulated, example report) | **One banner** at the top of the page | A badge on every tile |
| Usage against a limit | A **meter**: "3 of 5 scans" with a bar | A sentence |

### 4.2 Every piece of information, screen by screen

| Information | Where now | Now | Should be |
|---|---|---|---|
| **Headline score** | Overview, AI answers, Trends, Action plan, scorecard | Repeated tiles; "Overall" and "Site readiness" side by side | **One** headline on Overview. While visibility is simulated, call it "Site readiness" only. Once measured, show "Overall" with its two parts underneath (Readiness 69 · Visibility 41). Other tabs show only their own metrics. |
| **Change since last scan** | Overview (when it exists) | Small delta | Keep; show it next to every headline number. |
| **Readiness by area (5 areas)** | Overview "Site readiness by area"; Site audit list | Good list with bars and a one-line reason | Keep the format, but **merge it with "Biggest wins"** into one table: Area · score bar · top fix · effort · +points · Fix →. Today the same gaps appear in two blocks. |
| **Crawler access (13 bots)** | Site audit | Table grouped into scored and not scored | Keep. Add a short "What it costs you" column for blocked search bots (e.g. "Not in ChatGPT search results"). |
| **Rendering (raw vs browser)** | Site audit | Text and pills | A two-bar comparison: words in raw HTML vs words after JavaScript, plus a pricing visible ✓/✗ row. |
| **Structured data** | Site audit, Overview reason line | "Missing FAQPage, Product/SoftwareApplication." | Checklist: Organization ✓ · Product ✗ · FAQPage ✗, each ✗ with "Generate" linking to the fix. |
| **llms.txt** | Site audit | Status line | Status line plus the generated file in a code block with Copy. (Fine as is.) |
| **Content signals** | Overview reason, Site audit | One semicolon sentence | **Checklist with counts:** Question-style headings 2 (need 5+) ✗ · Pricing in HTML ✓ · Short direct answers 1 ✗ · Quotable facts 0 ✗ · Words readable 410 ✓. |
| **Fix list** | Action plan, Overview, final CTA | Table: fix, effort, gain bar, status, verify | Keep; it's the best screen. Drop the unexplained "Plan" checkbox column or label it ("Include in report"). Merge "Status" and "Verify" into one cell: To do → [Verify] → Verified ✓ / Not yet ✗. Show the 69 → 100 projection once, not three times. |
| **Fix detail** | Drawer from Action plan | Code and text | Structured text: Why (1 sentence) → Steps (numbered) → Code (copy) → Verify. |
| **AI answers (questions × engines)** | AI answers | Matrix; on phones it's squeezed | Matrix on desktop. **On phones: one card per question** with three engine chips (Mentioned #2 / Not mentioned / Locked). Drop the **Orbit** view. |
| **One AI answer** | Overview quote, answer drawer | Paragraph | Quote with **your brand highlighted green and competitors bold**, cited sources as chips, **sentiment** chip (data exists, unused), and "What the AI searched for" (data exists, unused). |
| **Competitors** | One "Top competitor" tile | Single name | **New table "Who AI recommends instead":** Competitor · times named · average rank · engines · in which questions. This is the homepage's promise; it needs a screen. |
| **Sources AI cites** | Overview list (4 rows), Outreach board | Two places, different shapes | One table: Source · times cited · questions · type (directory, forum, review, media) · outreach status. Overview shows the top 3 rows of the same table. |
| **Outreach pipeline** | Outreach | Status tabs over a list of sources | Keep the status tabs; make the list a real table (Source · type · times cited · status · last action). On phones, a stacked list. |
| **Trends** | Trends | Line chart; the example shows an empty chart | Line chart from 3 scans on. With 1–2 scans: a "Baseline set on Nov 27" card plus the schedule button, no fake chart. **Example report: seed 3 scans** (e.g. 52 → 61 → 69, labelled Example). |
| **Engines and their state** | Sidebar, settings, AI answers header | Badges per engine | Keep in the sidebar (good) and settings. Remove from other headers. |
| **Simulated status** | Badges on nearly every block | 7 badges on Overview | One banner per page ("Answers on this page are simulated. Connect Gemini to see real ones." [Connect]). Keep the small badge only inside the answers matrix, where it qualifies each cell. |
| **Plan and quota** | Settings | Limits listed; usage in one sentence | Meters: Scans 1 of 5 · AI checks 3 of 15 · Brands 1 of 1, each with a bar and a reset date. |
| **Pricing** | Pricing page | Four cards plus a comparison table | Keep (it works). Use proportional figures instead of monospace in the table; put "What's an AI check?" next to the AI check row as a tooltip. |
| **Public scorecard** | `/r/<id>` | 3 tiles, one misleading pill | See 5.1. |
| **Marketing explanations** | Home, `/why-geo`, FAQ | Story, table, FAQ | Fine after the 2026-12-12 cut. Keep explanations here, not in the workspace. |

---

## 5. What to change, in order (for Antigravity)

### P1, before launch

**5.1 Public scorecard: fix the bug, then make it worth sharing**
- Backend: in `get_public_scorecard`, ignore answers with `mode == "demo"` when building `engines`, and return `visibility_measured: false` when every answer is simulated.
- Page: show **one** headline (Site readiness when visibility isn't measured; Overall with its two parts when it is). Never show the same number twice.
- Add the **5-area breakdown** (bars, earned/max) and the **top 3 fixes** (name, effort, +points, no code), followed by "Check your own site free".
- Add Open Graph tags so a shared link shows the brand name and score.
- *Acceptance:* a scan with no AI key shows no "Mentioned" pill and no visibility number; a scan with real answers shows them; no number appears twice.

**5.2 One headline score per state**
- Overview: one score card. While visibility is simulated, label it "Site readiness" and remove "Overall uses readiness only". Once visibility is measured, show "Overall" with "Readiness X · Visibility Y" underneath.
- AI answers, Trends and Action plan headers show only their own metrics. AI answers keeps mention rate, average rank, sources; Trends keeps the chart; the Action plan shows "69 → 100 if you ship 4" once.
- *Acceptance:* on the example report the readiness number appears once per tab at most, and never under two different names.

**5.3 Example report shows every feature**
- Seed the sandbox with 3–6 outreach sources from its cited sources (statuses discovered, pitched, featured), read-only.
- Seed a 3-point trend history (labelled Example).
- *Acceptance:* no tab of the example report shows an empty state.

### P2, during the beta

**5.4** Overview: merge "Biggest wins" and "Site readiness by area" into one table (section 4.2).
**5.5** Content signals as a checklist with counts, in the Overview reason line and on Site audit.
**5.6** New "Who AI recommends instead" competitor table on AI answers.
**5.7** Answer quotes: highlight brand and competitors, add sentiment and "What the AI searched for".
**5.8** AI answers on phones: one card per question; remove the Orbit view.
**5.9** One "Simulated" banner per page; keep cell-level badges only in the matrix.
**5.10** Action plan: explain or remove the "Plan" column; merge Status and Verify.

### P3, polish

**5.11** Monospace only for code, URLs and measurements.
**5.12** Settings: usage meters; sentence-case buttons ("Upgrade to Starter").
**5.13** Site audit rendering check as a two-bar comparison.

---

## 6. What not to do

- Don't add more charts to look "SaaS". Every chart must answer a question the user has. Today, only Trends needs one.
- Don't rebuild the visual style. It works; the problems are repetition, empty demo tabs and the scorecard.
- Don't put concept explanations back into the workspace. Those live on `/why-geo` and in tooltips.
