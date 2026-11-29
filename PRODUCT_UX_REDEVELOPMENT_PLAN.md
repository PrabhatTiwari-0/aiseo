# AISEO — User-Perspective Diagnosis & UX Redevelopment Plan

## 1. Why a First-Time User Cannot Understand What AISEO Does

After inspecting every screen and workflow from a first-time user's perspective, the core problem is **not** missing backend capability—the backend (site crawler audit, JS-vs-HTML diff, Gemini/Perplexity/OpenAI probes, `/llms.txt` & JSON-LD generators, Outreach CRM, PDF export) is complete.

The problem is that the **`/workspace` UI puts 3D developer abstractions ahead of human comprehension**:

| What Happens Today | Why It Confuses the User |
| --- | --- |
| **Lands directly in a 3D force graph (`Constellation`)** | User sees a floating black diamond (`Kova CRM`), gray spheres, and curved lines in empty space—with no explanation of what the product does, what the graph means, or what action to take next. |
| **Sample data (`Kova CRM SANDBOX`) looks like the whole app** | There is no prominent inline **"Enter your own website to audit"** bar on the main screen; `+ New Scan` is a small button in the top-right corner. |
| **3D views obscure the actual data** | In `Constellation`, buyer prompts and cited URLs are tiny distant nodes you have to hunt and click. In `Site X-Ray`, the 3D slabs sit at the top of a mostly blank canvas with overlapping `<Html>` labels while the real audit lives in the right sidebar. |
| **5 disconnected tabs with technical jargon** | `Constellation`, `Site X-Ray`, `Outreach`, `Parity & Trends`, `Fix Studio` sound like separate tools instead of one clear story: **1. What AI says about you → 2. Why your site is blocked/invisible → 3. Exact fixes to ship.** |
| **No plain-English diagnosis** | Users see scores (`46 / 100`) and raw findings, but no clear summary sentence like: *"AI engines skipped you on 2 of 4 buyer questions because OAI-SearchBot is blocked in robots.txt and your pricing is hidden in JavaScript."* |

---

## 2. What the User's Goal Actually Is

A founder, marketer, or SEO opening AISEO wants to answer **four simple questions in under 60 seconds**:

1. **"When buyers ask ChatGPT, Gemini, or Perplexity for products like mine, do they recommend me or my competitors?"**
2. **"If they skip me (or get my pricing wrong), why?"** (Technical site blockers vs. missing third-party citations)
3. **"What exact code/content do I need to put on my website?"**
4. **"Which third-party articles/directories do I need to get listed on?"**

---

## 3. Recommended Plan: Targeted UX Redevelopment of `/workspace`

We should **keep** the entire FastAPI backend, the `/` marketing homepage, and all working features, and **redevelop `/workspace`** around a **Clarity-First, 4-Step Workflow** where readable diagnosis comes first and 3D is an optional visual lens rather than a barrier.

### Step 1: Replace the Empty 3D Landing with an **Executive Overview + Inline Scan Bar**
- **Top Banner (when viewing Sandbox):** Clear banner: *"Viewing Kova CRM Demo · Enter your domain below to audit your own brand in 30 seconds"* with an inline **URL + Brand Name + Competitors → Run Audit** bar.
- **Plain-English Diagnosis Card:** 3 bullet points automatically generated from the report:
  1. **Visibility Verdict:** e.g. *"Mentioned in 2 of 4 buyer questions (50%). Absent on category & budget queries."*
  2. **Biggest Technical Blocker:** e.g. *"OAI-SearchBot & GPTBot are blocked in `robots.txt`; `/llms.txt` is missing."*
  3. **Biggest Citation Opportunity:** e.g. *"Competitors win because `g2.com`, `forbes.com`, and `reddit.com` are cited as sources."*
- **4-Step Guided Navigation (Replacing Jargon Tab Names):**
  1. **Overview** *(Summary + Next Actions)*
  2. **AI Answers** *(Readable Prompt-by-Prompt Table & Citation Sources — with a toggle to view **3D Graph**)*
  3. **Site Audit** *(5-Layer Technical Checklist — with an optional **3D Stack** toggle)*
  4. **Fixes & Outreach** *(Step-by-step Action Plan: On-site code fixes + Off-site URLs to pitch)*
  5. **Trends** *(Score history & engine comparison)*

### Step 2: Make **AI Answers (formerly Constellation)** Readable by Default
- Show the **2D Matrix / Prompt Table by default** so the user immediately sees:
  - The exact buyer question (`"Best CRM under $50/month..."`)
  - Which AI engine answered (`Gemini`, `Perplexity`, `ChatGPT`)
  - Whether your brand was **Recommended (#1/#2)** or **Absent**
  - **What the AI actually said** (and any pricing hallucination warning)
  - **Which URLs the AI cited** (clickable links + `+ Add to Outreach`)
- Keep the **3D Citation Constellation** as a clean **"3D Graph View"** toggle button for users who want to explore the network visually.

### Step 3: Make **Site Audit (formerly Site X-Ray)** Immediately Understandable
- Lead with a clean **5-Check Interactive Audit List** (`1. AI Bot Access`, `2. Readable HTML vs JS`, `3. Structured Data (JSON-LD)`, `4. /llms.txt Manifest`, `5. Answer-Ready Copy`) showing **Pass / Warning / Critical** and **what to fix**.
- Make the **3D X-Ray Stack** either cleanly centered/framed without overlapping labels OR an optional visual mode toggle (`Checklist` / `3D Stack`), eliminating the giant blank space.

### Step 4: Connect **Fixes & Outreach** Directly to the Problems Found
- **On-Site Fixes:** Label each code block (`/llms.txt`, `robots.txt`, `JSON-LD`, `H2 Rewrites`) with the exact audit blocker it resolves (`Resolves: OAI-SearchBot blocked`).
- **Off-Site Outreach:** Seed **all** third-party cited URLs discovered across the scan (even if 1 item was previously saved in SQLite), and show **which buyer prompt** cited each URL so the user knows *why* pitching G2 or Forbes matters.

---

## 4. Decision Point

- **Option A — Targeted UX Redevelopment (Recommended):** Keep the FastAPI backend, `/` homepage, and all 3D components, and rebuild the `/workspace` layout around the **4-Step Clarity-First Workflow** (`Overview` → `AI Answers [2D/3D]` → `Site Audit [Checklist/3D]` → `Fixes & Outreach` → `Trends`) so any user immediately understands what AISEO does and what to do next.
- **Option B — Minimal Patch Only:** Keep the current 5 tabs as-is and only fix the `Site X-Ray` `<Html>` label overlap and `OutreachBoard` SQLite seeding.
