# How search works now, and what AISEO should say about it

**Date:** 2026-12-07
**For:** the AISEO owner, and Antigravity when it rewrites marketing copy
**Companion doc:** [PRODUCT_EXPERIENCE_ARCHITECTURE.md](PRODUCT_EXPERIENCE_ARCHITECTURE.md), which turns this into screens

This report covers four things:
1. What changed in search during 2025–2026.
2. What the terms SEO, AEO and GEO really mean to buyers.
3. Who we compete with and what they charge.
4. What AISEO already has, and how to explain it so a user understands it in one read.

Numbers come from third-party studies. They disagree, and each section says how far to trust them. **Don't put any number on the website until you have checked it against the original study.**

---

## 1. What changed in search

### 1.1 Fewer clicks from Google

- **Most Google searches end without a click.** SparkToro's study of US Google searches (Jan–Apr 2026, Similarweb panel) found **about 68% end without a click**, up roughly 7.5 points since 2024.
- **AI Overviews show on a large and growing share of searches.** Estimates go from 20% to nearly half of tracked queries, depending on who is measuring and which keywords they track.
- **When an AI Overview appears, the top organic result gets far fewer clicks.**

  | Source | What they measured | Drop |
  |---|---|---|
  | Ahrefs | Click-through rate of position 1 | 58% |
  | Seer Interactive | Organic click-through rate | 61% (1.76% → 0.61%) |
  | Pew Research | How often users click any result | About half as often (8% vs 15%) |

  Seer's later 2026 data shows partial recovery, so the true loss is somewhere around 40–60%, not one fixed number.

- **Being cited inside the AI answer matters.** Pages cited inside an AI Overview get about **120% more clicks** than pages that aren't cited (Seer, 2026). They still get fewer clicks than they would on a results page with no AI Overview.

**What this means for us:** "rank #1" is no longer the whole goal. The new goal is **being the source the AI answer names or cites**. AISEO is built around that idea.

### 1.2 AI assistants are a second front door, not a replacement

- **AI traffic is still small next to Google.** Ahrefs' live benchmark shows AI search sending about 0.5% of website traffic, against roughly 28% from search.
- **It is growing fast and spreading across more assistants.**
  - ChatGPT's referral traffic grew about 200% year on year (Semrush, Jan 2025 → Jan 2026).
  - ChatGPT's share of all AI referrals fell from about 87% to about 65% as Gemini, Perplexity and Claude grew (secondary source, Statcounter).
- **People use both.** Similarweb data suggests people aren't leaving Google; they add an AI assistant on top. B2B buyers especially ask ChatGPT or Perplexity for a shortlist ("best CRM for a 10-person startup"), then go to Google to check the vendors.

**What this means for us:**
- Don't sell AI search as "the end of SEO". Buyers don't believe it, and the data doesn't support it.
- Sell it as **the shortlist stage you can't see**. A buyer asks an AI for options before they ever reach your site. If you aren't in that answer, you never got a chance.

### 1.3 What makes an AI answer mention or cite a site

The evidence is thin and mostly produced by vendors. The findings that come up in more than one source:

| Factor | What we know | AISEO covers it? |
|---|---|---|
| **AI crawlers can read the page** | AI bots that get blocked in robots.txt, or that can't run JavaScript, can't use the content | ✅ Crawler check, raw-HTML check, JavaScript-vs-HTML diff |
| **Structured facts** | JSON-LD for the organisation, product, FAQ and prices helps engines pull facts | ✅ Schema check + JSON-LD generator |
| **Answer-first content** | Clear question headings, short direct answers, tables, statistics and quotes. The Princeton GEO paper reports up to 40% more visibility from statistics, citations and quotations | ✅ Content check + answer-first rewrites |
| **Being cited on third-party sites** | Engines lean heavily on review sites, Reddit, lists and comparison pages. One vendor study found the top 15 domains take about 68% of citations, with Reddit very large | ✅ Cited-source tracking + Outreach board |
| **/llms.txt** | A proposed standard, and engines don't clearly use it yet. Cheap to add, but it is not a ranking lever | ✅ Check + generator. The FAQ already says it isn't enough on its own, which is the honest framing |
| **Brand mentions and positive sentiment** | Assistants repeat how the web describes you | ⚠️ We record sentiment per answer but don't show any trend in sentiment over time |

**Conclusion:** AISEO already covers the factors the market agrees on. The product doesn't lack these features; the problem is **how we explain them**.

---

## 2. SEO, AEO and GEO in plain words

The industry uses these terms inconsistently. Practitioners say the tactics overlap by about 90%.

| Term | What people mean by it | What the buyer wants |
|---|---|---|
| **SEO** (search engine optimisation) | Ranking in Google's blue links | Traffic |
| **AEO** (answer engine optimisation) | Originally featured snippets, "People also ask" and voice answers. Now often means optimising for answer-style assistants (ChatGPT, Perplexity) | To be the answer |
| **GEO** (generative engine optimisation) | Being named or cited inside AI-generated answers. The term comes from a 2024 Princeton / Georgia Tech / IIT Delhi paper | To be recommended |
| **LLMO** | Shaping how language models describe a brand | Being described correctly |

**Recommendation:** buyers search for these acronyms, but they don't think in them. Use them in the page title, the FAQ and the meta tags so search engines and AI engines match us to the queries. On the page itself, **lead with the outcome**: "Get recommended by ChatGPT, Perplexity and Gemini."

**Suggested one-line definitions for the site:**
- **AI readiness:** can AI engines read and understand your site? (This covers what AEO means technically.)
- **AI visibility:** when buyers ask AI about your category, are you named, and in which position? (This is GEO.)
- **Citations:** which websites the AI used as its sources. That's where to get mentioned next.

---

## 3. Competitors and pricing

Prices come from third-party trackers dated 2–5 months ago. Check each vendor's own pricing page before quoting any of them.

| Tool | Entry price | What you get at entry | What it is mainly for |
|---|---|---|---|
| **Otterly AI** | about $29/mo | 15–20 prompts | Cheap monitoring |
| **Peec AI** | $95/mo (then $245, $495) | 50 prompts | Monitoring and competitor share of voice |
| **Semrush AI Visibility Toolkit** | $99/mo per domain | 25 prompts | Add-on for Semrush users |
| **Ahrefs Brand Radar** | from about $50 to $699 for all platforms | Custom prompts plus AI index | Add-on for Ahrefs users; large prompt database |
| **Profound** | Custom, enterprise (older reports: $99 for ChatGPT only) | — | Enterprise monitoring and analytics |

### 3.1 What the market charges for

Nearly every competitor prices by **prompts tracked × engines × how often they re-run**. Buyers have learned to compare on "how many prompts, on which engines, how often". **Our pricing page has to answer that question directly.** Today it describes the plans in three different ways that don't match each other; see §4.3.

### 3.2 Where AISEO is different

Most of these tools **show you a chart and stop there**. They monitor but don't tell you what to change. AISEO runs a complete loop:

> **See** whether AI recommends you → **Diagnose** why not (site audit) → **Fix** (generated code and content) → **Verify** (re-check the live site) → **Earn citations** (outreach) → **Track** (trends)

This is the positioning to own: **"Not just a visibility chart. A to-do list that raises it."** At $49 we also cost less than Peec and Semrush.

### 3.3 Where competitors are ahead

- **Larger prompt libraries.** Ahrefs indexes millions of prompts. We rely on the user typing their own prompts, plus the suggestions feature.
- **More engines.** Competitors cover Google AI Overviews / AI Mode, Claude, Copilot and Grok. We cover Gemini, Perplexity and OpenAI.
- **Analytics.** Competitors tie AI referral traffic to Google Analytics; we don't.
- **Teams.** Competitors offer seats, multi-client workspaces and API access. We advertise "REST API" and "white-label PDF" on Agency, but **neither exists as a user-facing feature** (see §4.3).

---

## 4. What AISEO has today, and what to say about each part

### 4.1 Feature inventory, from the code

| Feature | Where it lives | Status | What the user gets (say this) |
|---|---|---|---|
| Instant X-ray (`/audit/quick`) | Home hero | ✅ Works, no sign-up | "See your site the way AI crawlers see it, in 5 seconds." |
| AI readiness score (5 areas: crawlers, rendering, schema, llms.txt, content) | Workspace → Site audit | ✅ | "A 0–100 score for whether AI can read you, and exactly where you lose points." |
| JavaScript vs HTML diff | Site audit | ✅ Growth+ | "Find copy and prices that AI bots never see because they're loaded by JavaScript." |
| Live answer checks across Gemini, Perplexity and OpenAI | Workspace → AI answers | ✅ Needs engine keys; simulated otherwise | "Ask AI the questions your buyers ask. See whether you're named, your position, and who's named instead." |
| Share of voice vs competitors | Overview, AI answers | ✅ | "Your share of AI recommendations against each competitor." |
| Cited sources | AI answers, Outreach | ✅ | "The websites AI trusts in your category. That's where to get mentioned." |
| Action plan with points per fix | Workspace → Action plan | ✅ | "A ranked to-do list. Each item shows how many points it adds." |
| Fix generators (llms.txt, JSON-LD, robots.txt, answer-first rewrites) | Action plan / Fixes | ✅ | "Copy-paste code and content for each fix." |
| Re-check the live site | Action plan | ✅ | "Ship a fix, click Verify, and see your score move." |
| Outreach board | Workspace → Outreach | ✅ Starter+ | "Track your pitches to the sites AI cites." |
| Trends + scheduled scans | Workspace → Trends | ✅ API + UI | "Re-run weekly and watch your visibility over time." |
| Prompt suggestions | New scan dialog | ✅ | "We suggest the questions your buyers are likely asking." |
| Shareable scorecard image + public link | Top bar → Share | ✅ | "Share a scorecard with your boss or client." |
| PDF / Markdown report | Top bar | ✅ PDF Growth+ | "Export an executive report." |
| Accounts, quotas, Stripe checkout | Auth modal, Upgrade modal | ✅ Stripe only when keys are set | — |

### 4.2 Why users don't understand it today

From the code and the three QA rounds:

1. **Jargon comes before meaning.**
   - The home page talks about "/llms.txt", "JSON-LD", "raw HTML crawlability" and "grounded engines" before it says what the user gets.
   - Section names like "Answer Orbit" and "5-Layer X-Ray" are internal names. A buyer can't guess what they do.
   - The footer still says "3D Workspace".
2. **The two scores aren't introduced.** Users see Readiness, Visibility and Overall with no one-line explanation of each. It also isn't obvious that Overall currently means readiness only, while visibility is simulated.
3. **The loop isn't visible.** "How it works" lists three technical steps ("Audit Technical AI-Readiness / Probe Grounded AI Engines / Deploy Fixes & Seed Citations"). It never shows the user the before and after.
4. **No proof.** There are no testimonials, no customer results and no "here is a real answer where your competitor was named instead of you" moment, apart from the example report.
5. **Simulated vs live isn't explained up front.** Users without engine keys see simulated answers. That's honest, as long as the marketing page says so before they sign up.

### 4.3 Pricing page vs what the plans actually allow

The pricing cards, the comparison table and the backend limits (`app/core/entitlements.py`) disagree with each other. **Fix this before taking real payments.**

| Plan | Pricing card says | Backend actually allows | Problem |
|---|---|---|---|
| Free | 1 site · 3 prompts · 1 engine | 1 brand, 3 prompts/scan, 5 scans/mo, 15 answer checks/mo, Gemini only | Card matches. The 5 scans/mo limit isn't stated |
| Starter $49 | "15 prompts/wk", "30-day history" | 15 prompts/scan, 60 scans/mo, 150 checks/mo, Gemini + Perplexity | 15 prompts × 2 engines × weekly ≈ 130 checks, so it's consistent. No history limit exists in the code |
| Growth $149 | "50 prompts/**day**", all 3 engines | 50 prompts/scan, 300 scans, **500 checks/mo** | 50 prompts × 3 engines × daily = 4,500 checks/mo, **9× the actual limit** |
| Agency $299 | "10+ brands", "Unlimited BYOK", "REST API & SSE", "White-label PDF" | 25 brands, 1,500 checks (no limit when using your own keys) | There are no user API keys and no white-label option. **Remove these claims, or label them "coming soon"** |
| Comparison table | Starter outreach "Basic" | Starter has full outreach | Wording mismatch |

The recommended pricing model is in the companion doc, §9.

---

## 5. How to make it useful and understandable

Six principles. The companion doc applies each one to every screen.

1. **Lead with outcomes; explain the mechanism second.**
   - "Get recommended by AI", not "Probe grounded engines".
   - Keep technical names (JSON-LD, llms.txt) as small secondary labels for people who want them.
2. **Show a real answer before showing a score.** The most persuasive moment in this product is reading an actual ChatGPT/Perplexity answer that names your competitor and not you. Put that moment on the home page (example) and at the top of the workspace (your own data).
3. **Make the two numbers memorable:**
   - **Readiness:** can AI read you? We measure this on your site, so it's always real.
   - **Visibility:** does AI recommend you? We ask the engines. It's live with keys and labelled "Simulated" without them.
   - Overall comes later, once visibility is live.
4. **Every number gets a "so what" and a "next step".** A score with no action is a dead end. Every KPI tile should link to the fix that moves it.
5. **Show the loop as progress.** Use a visible checklist (See → Diagnose → Fix → Verify → Earn citations → Track) that fills in as the user goes. It doubles as onboarding.
6. **Be honest about what's simulated and what isn't built yet.**
   - Buyers in this category are sceptical; vendor statistics are everywhere.
   - Clear "Simulated" labels and no fake features are an advantage.
   - Never claim ranking guarantees.

### 5.1 Suggested copy

| Place | Now | Suggested |
|---|---|---|
| Hero H1 | "Know why AI engines cite your competitors instead of you." | Keep. It's strong |
| Hero subline | "Live X-ray in 5 seconds—no keys or sign-up." | "See if ChatGPT, Perplexity and Gemini can read your site, and what's stopping them from recommending you. Free, 5 seconds, no sign-up." |
| How it works step 1 | "Audit Technical AI-Readiness" | **"Check if AI can read you"**: bots, JavaScript, structured data |
| Step 2 | "Probe Grounded AI Engines" | **"Ask AI what your buyers ask"**: see who gets recommended |
| Step 3 | "Deploy Fixes & Seed Citations" | **"Fix it and get cited"**: copy-paste fixes, then outreach to the sites AI trusts |
| Features "Answer Orbit" | internal name | **"See every AI answer"** |
| Features "5-Layer X-Ray" | internal name | **"Find what blocks AI"** |
| Footer "3D Workspace" | out of date | "Workspace" |
| Auth modal description | "Save scan history, track monthly quotas, and unlock multi-engine visibility." | "Save your scans, track your AI visibility over time, and get your fix list." (Users don't want to "track quotas".) |

---

## Sources

- [Search Engine Land: Google zero-click searches reach 68% in early 2026](https://searchengineland.com/google-zero-click-searches-2026-study-479717)
- [Digital Applied: Zero-click search trends 2026, AI Overviews data update](https://www.digitalapplied.com/blog/zero-click-search-2026-ai-overviews-data-update)
- [Click-Vision: Zero-click search statistics](https://click-vision.com/zero-click-search-statistics)
- [Elite Content Marketer: 60 zero-click search statistics](https://www.elitecontentmarketer.com/zero-click-search-statistics/)
- [Prolinkage: AI Overviews zero-click B2B data](https://prolinkage.com/insights/ai-overviews-zero-click-b2b-data/)
- [Ahrefs: AI vs search traffic benchmark](https://ahrefs.com/benchmarks/ai-vs-search)
- [Search Engine Land: ChatGPT traffic vs Google study](https://searchengineland.com/chatgpt-traffic-google-study-473811)
- [Search Engine Journal: AI search isn't replacing Google, it's layering on top (Similarweb)](https://www.searchenginejournal.com/ai-search-isnt-replacing-google-its-layering-on-top-similarweb-data/583378/)
- [MarTech: ChatGPT sends less than 1% of Google's traffic](https://martech.org/chatgpt-sends-less-than-1-of-googles-traffic/)
- [Similarweb: AI search stats 2026](https://aisearch.similarweb.com/blog/gen-ai-stats/)
- [Search Engine Land: SEO vs GEO, AEO, LLMO](https://searchengineland.com/guide/seo-vs-geo)
- [Wikipedia: Generative engine optimization](https://en.wikipedia.org/wiki/Generative_engine_optimization)
- [Contently: AEO vs GEO vs LLMO](https://contently.com/2026/04/29/aeo-vs-geo-vs-llmo/)
- [Backlinko: SEO vs GEO](https://backlinko.com/seo-vs-geo)
- [Heuriso: AI visibility tool pricing 2026](https://heuriso.com/en/blog/ai-visibility-tools-pricing)
- [Ainora: AI visibility tracking tools, verified pricing](https://ainora.lt/blog/best-ai-visibility-tracking-tools-2026)
- [Marqeable: Best AI visibility tools 2026](https://www.marqeable.com/blog/best-ai-visibility-tools/)
- [Trustmary: Best AI search visibility tools](https://trustmary.com/ai-visibility/best-ai-search-visibility-tools/)
