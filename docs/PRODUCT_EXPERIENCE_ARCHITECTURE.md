# AISEO screen-by-screen product and design plan

**Date:** 2026-12-07
**Author role:** lead product designer and functionality architect
**For:** Antigravity to implement, and the owner to approve the decisions in §11
**Read first:** [MARKET_RESEARCH_SEO_AEO_GEO.md](MARKET_RESEARCH_SEO_AEO_GEO.md) (the why) and [WORKSPACE_DESIGN_SPEC.md](WORKSPACE_DESIGN_SPEC.md) (visual tokens and components already agreed)

This document says **what goes on each screen, in what order, and why**. It covers:
- the home page, pricing, login and sign-up;
- onboarding and the first scan;
- every workspace screen: Overview, AI answers, Site audit, Action plan, Outreach, Trends and Settings;
- the public share page and empty states;
- the pricing model and how plan limits appear in the UI.

Ground rules carried over from earlier decisions:
- **Calm-analytics tone** (Linear/Vercel-like).
- Use the existing `components/hud/ui/*` building blocks.
- **Simulated visibility is shown but always labelled.** It is excluded from Overall and from Outreach.
- Never advertise a feature that doesn't exist.

---

## 1. Product story: one loop everywhere

Every screen belongs to one step of this loop, and the UI should always show which step the user is on:

```
 SEE ─────────► DIAGNOSE ─────────► FIX ─────────► VERIFY ─────────► EARN CITATIONS ─────────► TRACK
 "Does AI       "Why not?"          "What do I     "Did it work?"    "Get mentioned where      "Is it getting
  recommend                          change?"                          AI looks"                 better?"
  me?"
 AI answers     Site audit          Action plan    Verify button     Outreach                  Trends
 Overview                           + Fixes
```

**Two numbers, always defined the same way.** Use these exact tooltips everywhere:

| Number | One-line definition | Source | Always real? |
|---|---|---|---|
| **AI readiness** (0–100) | "Can AI engines read and understand your site?" | Our crawler on your site | Yes |
| **AI visibility** (0–100) | "When buyers ask AI about your category, are you recommended?" | Live answers from Gemini, Perplexity and OpenAI | Only with engine access. Otherwise it shows a "Simulated" pill |
| Overall | Weighted blend | — | Shown as "Readiness only" until visibility is live |

---

## 2. Sitemap and routes

Routes in **bold** don't exist yet. Today, login and sign-up are a modal inside `/workspace`, and pricing is a section on the home page.

```
Public
  /                      Home (marketing)
  /pricing               ── new: full pricing page (home keeps a short teaser)
  /login                 ── new: page (the modal stays for in-app prompts)
  /signup                ── new: page; accepts ?url=&plan= to carry context
  /forgot-password       ── new (no password reset exists today; needed before launch)
  /r/[id]                ── new: public read-only report for the Share link
  /what-is-geo           ── new, optional: explainer article (SEO + AI-search landing page)
  /privacy  /terms       ── new (the footer links to #top today)

App (signed in or guest)
  /workspace                          Overview (default)
  /workspace?tab=answers              AI answers
  /workspace?tab=audit                Site audit
  /workspace?tab=plan                 Action plan (fixes open inside it)
  /workspace?tab=outreach             Outreach
  /workspace?tab=trends               Trends
  /workspace/settings                 ── new: Account · Engines & keys · Plan & usage · Schedules
  /workspace?scan=kova-sandbox        Example report (read-only)
```

Keep the existing `?tab=` values as aliases (`constellation` → answers, `xray` → audit, `fixes` → plan) so old links keep working.

---

## 3. Global navigation

### 3.1 Marketing navbar

```
[◆ AISEO]   Product ▾   How it works   Pricing   Example report        Sign in   [Check my site →]
```

- Replace "Why GEO / Capabilities / Try it" with names a buyer understands.
- **"Product ▾"** opens a small menu, one line per loop step, each pointing to the matching home section:
  - AI answers — "See what AI says about you"
  - Site audit — "Find what blocks AI"
  - Action plan — "Copy-paste fixes"
  - Outreach — "Get cited"
  - Trends — "Track progress"
- **Example report** is a first-class link. It's the best proof we have.
- **Sign in** goes to `/login`. The primary button scrolls to the hero input and focuses it.
- On mobile, the menu becomes a full-height sheet with the same order and the CTA pinned to the bottom.

### 3.2 Workspace shell

The existing AppSidebar, TopBar and PageHeader stay. The sidebar changes like this:

```
┌──────────────────────┐
│ [icon] spendsmate  ▾ │  brand/scan switcher (exists)
├──────────────────────┤
│ MONITOR              │
│  ◎ Overview          │
│  ▤ AI answers    12  │  count = prompts × engines
│  ↗ Trends            │
│ IMPROVE              │
│  ⌕ Site audit   3 ⚠  │  count = critical issues
│  ☑ Action plan  4    │  count = open items
│  ✉ Outreach     6    │  count = discovered targets
├──────────────────────┤
│ ENGINES              │
│  Gemini     ● Live   │  ← each row is a STATUS row (not a filter).
│  Perplexity ◐ Sim    │    Clicking opens Settings › Engines (it opens
│  OpenAI     ○ Off    │    a modal today, which looks like a filter)
├──────────────────────┤
│ Usage  ▓▓▓▓░░ 9/15   │  ← new: answer checks this month; links to Plan & usage
│ Free plan · Upgrade  │
│ ⚙ Settings  ⎋ Sign out│
└──────────────────────┘
```

The TopBar holds: page title, last-scan time, **[Re-scan]**, **[Share]**, **[Export ▾]** (PDF/MD) and **[+ New scan]**.

In the example report, a slim banner sits above the TopBar:
> "You're viewing an example report. [Check your own site →]"

On the example report, write actions are disabled, including Outreach "Add target", which still works there today.

---

## 4. Home page (`/`)

**Job:** in 10 seconds the visitor should understand: "AI assistants recommend products; this tool shows whether they recommend mine, and helps me fix it." In 60 seconds they should have run the free X-ray.

Section order, top to bottom. Existing components are named in brackets.

### 4.1 Hero [Hero + XRayHero]

```
┌──────────────────────────────────────────────────────────────────────────┐
│  FOR GEO / AEO · ChatGPT · Perplexity · Gemini       (small eyebrow)     │
│                                                                          │
│  Know why AI engines cite your competitors instead of you.               │
│                                                                          │
│  See if AI can read your site, and what's stopping it from               │
│  recommending you. Free · 5 seconds · no sign-up.                        │
│                                                                          │
│  [ linear.app                                  ] [ X-ray my site → ]     │
│  or  view an example report                                              │
│                                                                          │
│  ┌──── X-ray lens (existing) ────┐   Result appears inline:              │
│  │ what humans see │ what AI sees │   Readiness 62 · 3 issues          │
│  └───────────────────────────────┘   [ Get the full fix list — free → ]  │
└──────────────────────────────────────────────────────────────────────────┘
```

- Keep the current H1 and the X-ray lens. The lens is the most distinctive thing on the page.
- After a quick X-ray, the result card shows:
  - the score;
  - the top 3 issues in plain words, e.g. "GPTBot is blocked", "Your prices load only with JavaScript";
  - **one CTA:** "Get the full fix list — free". It goes to `/signup?url=<their site>`. Their site carries into onboarding, so the next step continues the same task instead of restarting it.
- Rate-limited state: "You've used today's free checks. Create a free account to keep going." The link goes to `/signup`, not `/workspace`.

### 4.2 "This is what AI tells your buyers" (new, the proof moment)

Show one realistic, **clearly labelled example** AI answer to a buyer question, e.g. "What's the best CRM for a 10-person startup?":
- competitor names highlighted in one colour;
- an empty slot where "your brand" should be;
- the cited sources as chips below the answer.

Caption: "AI assistants build shortlists from sources like these. If you're not in the answer, you never got a chance."

Link: "See a full example report →".

- **Why:** reading a real answer that excludes you is the emotional trigger. Charts don't do this.
- Reuse the `AnswerCard` styling with the example scan's data, labelled "Example".

### 4.3 Why it matters [ProblemSection + GeoStory]

Keep the five-scene scroll story. Cut each scene to **one headline, one sentence and one visual**. It should carry 2–3 market facts **with a source line under each**, for example "Clicks on the top Google result fall sharply when an AI Overview appears — Ahrefs, 2026". Pick the figure after checking the original study, per the research doc.

End the section with a small SEO vs AEO vs GEO table, 3 columns × 3 rows:

| | Goal | Measured by |
|---|---|---|
| SEO | Rank in Google | Clicks |
| AEO | Be the direct answer | Answer boxes, voice |
| **GEO** | **Be recommended by AI** | **Mentions + citations** |

Caption: "You still need SEO. AISEO adds the part SEO tools don't measure."

### 4.4 How it works [WorkflowSection]

Three steps. Each gets a short UI clip (looping video or GSAP) of the real screen, **not** an icon:
1. **Check if AI can read you.** Visual: the site audit with five meters filling.
2. **Ask AI what your buyers ask.** Visual: the answers grid lighting up mentioned / not mentioned.
3. **Fix it and get cited.** Visual: an action plan item → copy code → Verify → score goes up.

### 4.5 Features [FeaturesSection]

Rename the four blocks after outcomes. Each one has a screenshot or clip on one side and 3 bullets on the other, alternating sides:

| Block | Title | Bullets (what you get) |
|---|---|---|
| 01 | **See every AI answer** | Your position in each answer · Who's named instead · Which sources AI used |
| 02 | **Find what blocks AI** | AI bots blocked in robots.txt · Content hidden behind JavaScript · Missing structured data |
| 03 | **Copy-paste fixes, then verify** | Generated llms.txt, JSON-LD and robots.txt · Answer-first rewrites · One-click re-check |
| 04 | **Get cited and track progress** | Outreach list of the sites AI trusts · Weekly re-scans · Trends you can share |

Technical names (JSON-LD, llms.txt) appear only as small grey tags under each bullet.

### 4.6 Pricing teaser

Show 4 compact cards: name, price, **one line each for prompts, engines and how often re-runs happen**, and the CTA. Below them: "Compare plans in detail →" linking to `/pricing`. Move the long comparison table off the home page.

### 4.7 FAQ [FAQSection]

Keep the existing four questions and add these:
- What's the difference between SEO, AEO and GEO?
- What are "simulated" answers and when are they live?
- Do you guarantee I'll be recommended? (No. We show you where you stand and what to fix.)
- Which AI engines do you check? (Gemini, Perplexity, OpenAI today.)
- How is this different from Semrush / Ahrefs / Peec? (They mainly monitor; we diagnose, fix and verify too.)
- Is my data private?

### 4.8 Final CTA and footer

- Final CTA: repeat the URL input. Don't send people elsewhere.
- Footer columns:
  - **Product:** Workspace, Example report, Pricing
  - **Learn:** What is GEO, FAQ
  - **Company:** Contact, Privacy, Terms
- Rename "3D Workspace" to "Workspace", and give Privacy & Terms real pages.

**Home acceptance criteria:**
- The H1, the subline and the URL input are all visible above the fold at 1280×800 and at 390×844.
- A quick X-ray result shows a single CTA that goes to `/signup?url=…`.
- No technical acronym appears in any H2.
- Every statistic has a visible source line.

---

## 5. Pricing page (`/pricing`)

**Job:** answer "how many prompts, on which engines, how often, and what happens when I hit the limit". That's how buyers compare this category.

```
                Simple pricing. Cancel anytime.        [ Monthly | Annual −20% ]

 ┌── Free ──────┐ ┌── Starter ───┐ ┌── Growth ★ ──┐ ┌── Agency ────┐
 │ $0           │ │ $49/mo       │ │ $149/mo      │ │ $299/mo      │
 │ Try it on    │ │ Solo founder │ │ Marketing    │ │ Agencies &   │
 │ your site    │ │ & small SaaS │ │ teams        │ │ multi-brand  │
 │──────────────│ │──────────────│ │──────────────│ │──────────────│
 │ 1 brand      │ │ 1 brand      │ │ 3 brands     │ │ 25 brands    │
 │ 3 prompts    │ │ 20 prompts   │ │ 50 prompts   │ │ pooled       │
 │ Gemini       │ │ 2 engines    │ │ 3 engines    │ │ 3 engines    │
 │ On demand    │ │ Weekly       │ │ Weekly       │ │ Weekly + BYOK│
 │──────────────│ │──────────────│ │──────────────│ │──────────────│
 │ [Start free] │ │ [Start]      │ │ [Start]      │ │ [Start]      │
 └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘
   "What's an answer check?"  1 prompt × 1 engine × 1 run = 1 check.  (inline explainer)

 ── Compare every feature ──  (grouped table: See · Diagnose · Fix · Track · Team)
 ── Pricing FAQ ──  limits · simulated vs live · own API keys (BYOK) · refunds · switching plans
```

**Rules:**
- Every number on this page comes from **one source**: `GET /api/billing/plans`, extended with display fields.
  - Hard-coded `PLANS` in `PricingSection.tsx` must go. That is how the copy drifted from the backend (research doc §4.3).
- Show "most popular" on Growth only.
- Annual toggle: show the monthly-equivalent price with "billed $X yearly" under it.
- Don't list features that don't exist (REST API, white-label). If the owner wants to show them, put them in a separate "Coming soon" row.
- CTAs:
  - Free goes to `/signup`.
  - Paid plans go to `/signup?plan=growth`; after sign-up, the user goes straight to Stripe Checkout.
  - If the user is already signed in, paid plans go straight to Checkout.

---

## 6. Login and sign-up (`/login`, `/signup`, `/forgot-password`)

**Job:** get through with no friction, and **keep the task the user was doing**.

```
┌────────────────────────────────┬─────────────────────────────────────────┐
│ ◆ AISEO                        │                                         │
│                                │   Your X-ray for linear.app             │
│ Create your free account       │   Readiness 62                          │
│                                │   ✕ GPTBot blocked                      │
│ [ Continue with Google ]  (P1) │   ✕ Prices load with JavaScript         │
│ ───────── or ─────────         │   ✓ JSON-LD found                       │
│ Work email  [              ]   │                                         │
│ Password    [              ]   │   Sign up to get the full fix list and  │
│ Name (optional)                │   see what AI says about you.           │
│                                │                                         │
│ [ Create account → ]           │   (If no ?url: a short testimonial or   │
│ Already have an account? Sign in│    the loop diagram instead)            │
│ By signing up you agree to Terms│                                         │
└────────────────────────────────┴─────────────────────────────────────────┘
```

- **Sign-up** asks for **email and password only**. Name is optional. Ask for the company or site later, inside onboarding.
- **Context passing:**
  - `?url=` shows their X-ray on the right panel and pre-fills onboarding.
  - `?plan=` shows "You're starting Growth", and Checkout follows sign-up.
- **Login** uses the same layout. The right panel shows "Welcome back" plus the last-scanned brand, if a cookie or localStorage has one.
- **Forgot password** is required before launch; it doesn't exist today (no endpoint). The flow: email → reset link → new password.
- **Errors:**
  - shown inline under the field ("That email already has an account. Sign in?");
  - the password rule is shown before the user submits;
  - the button shows a busy state while submitting.
- The **AuthModal stays** for in-app moments, e.g. a guest clicking Save or a paid feature. It gets the same copy and the same fields.
- On mobile, the right panel collapses into a short summary strip above the form.

---

## 7. Onboarding: first scan (after sign-up, or "New scan")

Today the ScanModal asks for everything at once. Replace it with a 4-step flow, full-page on first run and a modal afterwards:

```
 Step 1 Your site      Step 2 Competitors     Step 3 Buyer questions     Step 4 Engines
 ●───────────────────── ○ ───────────────────── ○ ─────────────────────── ○

 1  URL (pre-filled) · Brand name (guessed from the page title, editable) · Category (one line)
 2  "Who do buyers compare you with?"  Suggested chips + add your own (max by plan)
 3  "What would a buyer ask AI?"  Suggested prompts (existing suggestPrompts), tick/untick,
    counter: "5 of 15 prompts on Starter"
 4  Engine cards: Gemini ● Live / Perplexity 🔒 Starter / OpenAI 🔒 Growth
    If no live engine: "We'll show simulated answers, clearly labelled, until you connect an
    engine or upgrade." [Run scan →]
```

- The next screen is the existing **LiveScanView** (GSAP-sequenced site checks), then Overview.
- Overview then shows a **Getting-started checklist**. It's dismissible and tied to the loop:
  - ☐ Read what AI says about you
  - ☐ Fix your top issue
  - ☐ Verify the fix
  - ☐ Add your first outreach target
  - ☐ Schedule a weekly re-scan

**Acceptance:** a user who arrives from the hero X-ray finishes step 1 with zero typing, and the first scan starts in under 4 clicks.

---

## 8. Workspace screens

Every screen follows the same layout:
1. **PageHeader**: title, one-line explanation of what this screen answers, primary action.
2. **KPI row** (optional).
3. **One main visual.**
4. **Detail table.**
5. **Drawer** for a single item.

**Text rule:** no paragraph longer than 2 lines on any app screen. Longer explanations go behind an `ⓘ` popover or into the drawer.

### 8.1 Overview: "How am I doing, and what should I do next?"

```
┌ PageHeader: spendsmate.com · scanned 2h ago · Gemini Live · Perplexity Sim   [Re-scan] ┐
│                                                                                        │
│ ┌ AI readiness ┐ ┌ AI visibility  SIM ┐ ┌ Share of voice ┐ ┌ Open fixes ┐              │
│ │ 62  ▲ +8      │ │ 41  (simulated)    │ │ 18% · #3 of 5  │ │ 4 · +60 pts│  KpiTiles    │
│ │ ▁▂▃▅▆ spark   │ │ Connect engine →   │ │ ▓▓░░░░          │ │ Open plan →│  click → tab │
│ └──────────────┘ └────────────────────┘ └────────────────┘ └────────────┘              │
│                                                                                        │
│ ┌ What AI says about you ────────────────────────┐ ┌ Biggest wins ────────────────┐    │
│ │ "best expense app for freelancers" · Perplexity│ │ Unblock GPTBot      +25 ▓▓▓▓ │    │
│ │ …recommends Expensify, Ramp and Zoho…          │ │ Add Product JSON-LD +20 ▓▓▓  │    │
│ │ You: not mentioned   Competitors: 3            │ │ Server-render prices +20 ▓▓▓ │    │
│ │ [See all 12 answers →]                         │ │ [Open action plan →]         │    │
│ └────────────────────────────────────────────────┘ └──────────────────────────────┘    │
│                                                                                        │
│ ┌ You vs competitors (share of AI mentions) ─────┐ ┌ Where AI gets its sources ───┐    │
│ │ Expensify ▓▓▓▓▓▓▓ 34%                           │ │ g2.com        5 answers      │    │
│ │ Ramp      ▓▓▓▓▓ 24%                             │ │ reddit.com    4              │    │
│ │ You       ▓▓▓ 18%                               │ │ capterra.com  3  [Outreach →]│    │
│ └────────────────────────────────────────────────┘ └──────────────────────────────┘    │
│                                                                                        │
│ Getting started ☐☐☐☐☐ (first run only)                                                 │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Featured answer:** pick the most damaging one: the brand not mentioned and the most competitors named. With simulated data, the card carries the "Simulated" pill.
- Every tile and card links to the screen that explains it.
- **Acceptance:** each element answers "so what / what next" with a link; there are no orphan numbers.

### 8.2 AI answers: "What exactly does AI say when buyers ask?"

```
 PageHeader  [Engine: All | Gemini | Perplexity | OpenAI]  [Mentioned | Not mentioned]  [View: Grid | List]

 Grid view (default):  prompts as rows × engines as columns
                   Gemini   Perplexity   OpenAI
 best expense app    #2 ●     — ○          #4 ●
 expense for teams   — ○      #1 ●         — ○
 …
 Cell = position or "not mentioned"; colour = mentioned/not; click → AnswerDrawer
```

- **AnswerDrawer** (exists):
  - full answer text, with **your brand highlighted green and competitors highlighted neutral/amber**;
  - position;
  - sentiment;
  - cited sources (each with "Add to outreach");
  - the search queries the engine ran.
- **List view** is the current DataTable, for sorting and search.
- **Simulated:** a column header pill per engine, plus the slim banner "Perplexity answers are simulated. [Connect]".
- The engine filter lives in the toolbar only. Sidebar engine rows are status rows (see §3.2).

### 8.3 Site audit: "Can AI read my site?"

```
 PageHeader: "Can AI engines read your site?"   Readiness 62/100   [Re-check site]

 ┌ AI crawlers ┐ ┌ Rendering ┐ ┌ Structured data ┐ ┌ llms.txt ┐ ┌ Content ┐   ← 5 layer cards
 │ 15/25 ▓▓▓░  │ │ 10/20     │ │ 12/20           │ │ 0/15     │ │ 25/20…  │     points + meter
 └─────────────┘ └───────────┘ └─────────────────┘ └──────────┘ └─────────┘     click = filter

 Checks table: status · check (plain words) · what we found · points · [Fix →]
   ✕  GPTBot is blocked by robots.txt     "Disallow: /" for GPTBot     −10   Fix →
   ✓  Page renders without JavaScript     2,340 words in raw HTML        —

 "What AI sees" panel (Growth+): raw HTML vs rendered side by side, hidden words highlighted.
   Free/Starter: locked preview with a sample + "Available on Growth".
```

Every failed check links to its action plan item, which already has the generated fix.

### 8.4 Action plan: "What do I change, and did it work?"

```
 PageHeader: "4 fixes · up to +60 readiness points"   [Verify all fixes]
 Progress: Readiness 62 ──────────●────────── potential 100

 To do (sorted by gain)                         Done / Verified
 ┌──────────────────────────────────────────┐
 │ Unblock AI crawlers        +25 ▓▓▓▓▓  ~5m │  (shared gain scale, R3, done)
 │ Add Product JSON-LD        +20 ▓▓▓▓   ~15m│
 └──────────────────────────────────────────┘
 Click → Drawer: why it matters (2 lines) · steps · generated code (CopyCodeBlock) ·
         [Mark done] [Verify on live site] → result: "15 → 25 ✓ verified"
```

- Statuses: To do → Done (user says) → Improved / Verified (we checked).
- Each status gets a distinct StatusPill.
- After verifying, show the score change as a toast, plus a Trends annotation ("Fix verified").
- Fix Studio content (answer-first rewrites, etc.) lives in the drawer, not on a separate wall of text.

### 8.5 Outreach: "Where should I get mentioned?"

```
 PageHeader: "Sites AI cites in your category"   [+ Add target]
 Pipeline counts:  Discovered 6 → Pitched 2 → Featured 1 · Ignored 0   (Segmented filter)

 Table: site · cited in (N answers, bar) or "Added manually" · status · last update · [Open]
 Drawer: which prompts cited it (links to answers) · suggested pitch angle · notes · status
```

- Locked on Free. Show a preview with sample rows and "Available on Starter".
- Simulated answers never create targets (already decided and built).

### 8.6 Trends: "Is it getting better?"

```
 PageHeader   [Range: 30d | 90d | All]   Schedule: [Weekly ▾ Mon 9:00]  (exists in TrendsView)
 Line chart: Readiness + Visibility (visibility line dashed where simulated)
   with annotations: "Fix verified: Unblock crawlers", "Scan"
 Below: Share-of-voice over time (stacked or small multiples per competitor)
 Table: scan history (date · readiness · visibility · mode · [Open])
```

### 8.7 Settings (`/workspace/settings`, new)

Four tabs:
1. **Account:** name, email, password, delete account.
2. **Engines & keys:**
   - one card per engine: status, model, connect key (BYOK on Growth+), test connection;
   - replaces the current engine modal;
   - the sidebar engine rows link here.
3. **Plan & usage:**
   - current plan;
   - usage meters for brands, answer checks this month and scans, with the reset date;
   - [Change plan] → `/pricing`;
   - invoices (Stripe customer portal link).
4. **Schedules:** list of recurring scans per brand, also reachable from Trends.

### 8.8 Public report (`/r/[id]`, new)

- Read-only, no sidebar.
- Content: brand, scan date, the readiness/visibility tiles (simulated pill included), top 3 issues, share-of-voice bar, and the scorecard image (exists at `/api/scorecard/[id]`).
- Footer CTA: "Check your own site free →".
- `noindex` unless the owner opts in.
- Every shared link markets the product (viral loop).

### 8.9 Empty, loading, locked and error states (all screens)

| State | Pattern |
|---|---|
| No scan yet | EmptyState: faded preview of the screen + one CTA "Run your first scan" |
| Loading | Skeletons shaped like the final layout. No spinners for more than 300 ms of content |
| Locked by plan | Real layout with sample data, blurred / desaturated, plus a "Available on Growth · Upgrade" card. Never a blank page |
| Simulated | "Simulated" pill on the number and one slim banner per page with [Connect engine] |
| Engine error | Inline on the answer row: "Perplexity didn't respond. [Retry]". The scan still completes |
| Quota hit | UpgradeModal with the exact limit hit, the reset date and what the next plan gives |

---

## 9. Pricing model and how limits appear

### 9.1 Recommended model

Keep the prices ($0 / $49 / $149 / $299, annual −20%). They undercut Peec ($95) and Semrush ($99), and we include fixes as well as monitoring. **Fix what each plan promises** so it matches the backend and the buyer's way of comparing.

**Unit:** one **answer check** = 1 prompt × 1 engine × 1 run. Show this definition on the pricing page.

| | Free | Starter | Growth | Agency |
|---|---|---|---|---|
| Brands | 1 | 1 | 3 | 25 |
| Prompts tracked per brand | 3 | 20 | 50 | 100 |
| Engines | Gemini | Gemini + Perplexity | All 3 | All 3 |
| Automatic re-runs | Manual only | Weekly | Weekly | Weekly |
| Answer checks / mo (set backend to this) | 15 | **180** (now 150) | **650** (now 500) | 2,000 pooled (now 1,500) + unlimited with your own keys |
| Site audits & quick X-ray | ✓ | ✓ | ✓ | ✓ |
| JS-vs-HTML diff | — | — | ✓ | ✓ |
| Fixes | Top fix fully shown, others previewed | All | All | All |
| Verify fixes | ✓ | ✓ | ✓ | ✓ |
| Outreach | — | ✓ | ✓ | ✓ |
| PDF export | — | — | ✓ | ✓ |
| Use your own engine keys (BYOK) | — | — | ✓ | ✓ |
| API / white-label | — | — | — | "Coming soon" only, until built |

How the check counts were sized:
- Starter: 20 prompts × 2 engines × ~4.3 weeks ≈ 172, so 180.
- Growth: 50 × 3 × 4.3 ≈ 645, so 650.

**The owner must check engine API costs** before raising these limits; it's a margin decision.

### 9.2 Limits in the UI

- **Always visible:** the sidebar usage meter (§3.2).
- **At 80%:** a quiet banner on Overview: "You've used 80% of this month's answer checks. Resets Jan 1."
- **At the limit:** the action that would exceed it opens the UpgradeModal, and the rest of the app keeps working. The modal shows:
  - the exact limit;
  - the next plan's limit;
  - the price difference;
  - the BYOK alternative on Growth+.
- **Locked features:** use the locked pattern in §8.9 at the moment of need, e.g. clicking "What AI sees" on Starter. Never hide the feature.
- **Upgrade path:** UpgradeModal → Stripe Checkout → back to the same screen with the toast "You're on Growth".

---

## 10. Phasing for Antigravity

**P0: honesty and comprehension.** Small changes, high impact; do first.
1. Fix the pricing copy so it matches the backend, driven by `/api/billing/plans` (§5, §9). Remove the API and white-label claims.
2. Apply the home copy changes (research doc §5.1).
3. Rename feature blocks, the footer label and the navbar items.
4. Give Privacy and Terms real pages.
5. Disable "Add target" on the example report.
6. Make sidebar engine rows status rows linking to Settings › Engines.

**P1: flows that convert.**
1. `/signup` and `/login` pages with `?url=` / `?plan=` carry-over.
2. Forgot password.
3. 4-step onboarding.
4. Getting-started checklist.
5. `/pricing` page.
6. Settings page with Plan & usage.
7. Sidebar usage meter and nav counts.

**P2: proof and visuals.**
1. Home "What AI tells your buyers" section.
2. How-it-works clips.
3. Answers grid view.
4. Overview featured answer.
5. Trends annotations.
6. `/r/[id]` public report.
7. `/what-is-geo` article.
8. Google sign-in.

Each item should ship with the acceptance check written next to it in this document. Claude re-tests on the production preview after each phase.

---

## 11. Decisions the owner needs to make

1. **Answer-check limits** (§9.1): approve 180 / 650 / 2,000, or keep the current 150 / 500 / 1,500 and change the copy to match instead.
2. **Free plan fixes:** show only the top fix in full (recommended, it creates an upgrade moment), or all fixes.
3. **Google sign-in in P2**, or earlier.
4. **Public report pages:** `noindex` by default (recommended), or indexable for SEO.
5. **"Coming soon" row** for API / white-label on pricing, or drop it entirely.
