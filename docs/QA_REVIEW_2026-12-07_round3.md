# AISEO hands-on review, round 3: 7 Dec 2026

This round re-tests every item in `docs/QA_REVIEW_2026-12-07_round2.md`.

## How it was tested
- **Frontend:** a production build of the current working tree on :3001.
- **Backend:** the dev backend on :8000.
- **Production checks:** a production-mode backend on :8010 (`ENVIRONMENT=prod`), pointed at a **copy** of the database. Probed with two registered users and a signed-out client.
- **Browser:** headless Chrome at 1440×900 and 390×844.
- **Real database:** this round created no scans in it; it still holds the owner's 4 scans.

## Automated checks

| Check | Result |
|---|---|
| Backend tests | **36 pass** (2 new) |
| TypeScript | clean |
| Build | passes |
| Homepage first-load JavaScript | 172 kB |
| Workspace first-load JavaScript | 181 kB |
| Runtime errors | none |

**Verdict:** every critical and important item from round 2 is fixed and verified. What's left are leftovers of the simulated-data work in two places (Trends and the AI Answers side panel), a frontend merge that undoes the outreach clean-up, and polish.

---

## 1. Round-2 items: status

| # | Item | Status | Evidence |
|---|------|--------|----------|
| N1 | Probe wiped the scan's owner | ✅ Fixed | In production: other user and signed-out `/probe` get 404. After the owner probes, verifies and patches, other users and signed-out clients still get 404, and the owner can still delete (204). The save is now an upsert (`ON CONFLICT … DO UPDATE`) |
| N2 | `POST /scan` returned 502 for the 429 limit | ✅ Fixed | Signed-out scans in production: `[200 ×5, 429, 429]` |
| N3 | "Fix these in the workspace" lost the URL | ✅ Fixed | Hero (stripe.com), then "Fix these", opens the scan modal prefilled with the URL and "Stripe" |
| N4 | Mislabelled issue chips | ✅ Fixed | stripe.com shows "No structured data · −10". example.com shows three distinct correct chips. The API returns `code` per issue |
| N5 | Simulated visibility shown as real | ⚠️ **Mostly fixed. See R1, R2** | Overview shows "Visibility: Connect engine / Add key". Share of voice and the question grid show a "not measured yet" state. Old scans were backfilled (all four now have overall = readiness) |
| N6 | "best this category options" | ✅ Fixed | "What are the best tools for small and growing teams?" |
| N7 | Mobile menu clipped by backdrop-blur | ✅ Fixed | All 6 menu items visible and clickable; nothing shows through |
| N8 | X-ray card overflow and clipping | ✅ Fixed | stripe.com: the H1 truncates with an ellipsis, every value is visible, and no row is clipped |
| N8 | Point-cloud labels on the dots | ✅ Fixed | Labels sit below each cluster. The caption changes from "Scattered mentions" to "YourBrand · shortlisted" after forming |
| B8 | Old self-outreach rows | ⚠️ **Not fixed in the UI. See R3** | |

### Design targets

| Target | Round 1 | Round 2 | Now | Goal |
|---|---|---|---|---|
| Homepage words | 952 | 853 | **718** | ≤ 500 ⚠️ (see note) |
| Desktop height | 8,077 | 7,016 | **6,420** | ≤ 6,500 ✅ |
| Phone height | 11,440 | 9,551 | **8,857** | ≤ 9,000 ✅ |
| Pricing words | 259 | 154 | **127** | ≤ 130 ✅ |
| FAQ words | 166 | 166 | **108** | ✅ |
| Why GEO height | 3,123 | 2,358 | **2,043** | ≤ 2,200 ✅ |

**Note on the word target.** About 100 of the 164 hero words are the *illustrated web page inside the X-ray card* ("Invoicing that pays…", "$12/mo", the FAQ rows). That's picture, not prose. Excluding it, the reading load is about 600 words. The remaining prose is spread fairly evenly (Why GEO 132, Features 123, Pricing 127, FAQ 108). Cutting further would mean removing content, not tightening it. **Recommendation:** count the target as met, or measure prose only and target ≤ 550. Further cuts are optional (R6).

---

## 2. Remaining problems

### R1: Important. Trends still shows simulated visibility, and leaks the `−1` placeholder
- **Table:** the Visibility column shows **"−1"** for each demo scan. The backfill stores `visibility_score = -1` in SQLite as the "no score" marker. `list_recent` converts it to `null`, but the brand-trends query doesn't.
- **Chart:** the Visibility line is plotted at **0**, reading as a real zero.
- **Gemini card** at the top: "**50/100 · 50% mentions**" (simulated).
- **Mention rate column:** "50%" (simulated).
- **Fix:**
  - In `app/repositories/sqlite.py`, map `-1` to `None` in **every** query that returns `visibility_score`. That includes brand trends and any history or summary query. Better: put the mapping in one place, in a row-to-model helper.
  - In `TrendsView.tsx`, leave out the Visibility series and the Mention-rate column for points with `visibility_score == null` (show "—"), and plot only measured points.
  - Replace the per-engine card with the same "Connect engine" empty state when that engine's probes were simulated.
- **Test:** `GET /api/brands/{b}/trends` for a demo-only brand returns `visibility_score: null`, never −1.

### R2: Important. The AI Answers side panel still shows simulated numbers as facts
On the AI Answers tab, the brand panel on the right (`NodeInspectorDrawer.tsx`) shows:
- "Overall AISEO 20/100" (correct)
- "**Mention rate 50%**"
- "**Engine parity: GEMINI 50/100 (50%)**"
- **Share of voice** "splitwise 4 · 66.7%, spendsmate 2 · 33.3%"

**Fix:** use the same rule as Overview. When all of the brand's probes are simulated, hide mention rate, engine parity and share of voice behind "Visibility not measured yet. Connect an AI engine." The left rail already shows "Visibility –" correctly.

### R3: Important. The Outreach board re-adds your own domain and simulated citations
- The backend no longer seeds them, but `OutreachBoard.tsx` (lines ~52-79) **merges every cited URL from the report** (`top_citation_urls` plus `prompt_results[].cited_sources`) into the list. So "spendsmate.com · Corporate" is back, as a target to pitch.
- **The real database still holds simulated outreach rows** (g2.com/categories and reddit.com/r/SaaS for spendsmate, Duck and photon), plus a **"Kova CRM"** row written from the example scan.
- **Fix:**
  1. In the merge, drop URLs whose host matches the brand's own domain (`new URL(report.url).hostname`, compared without `www.`).
  2. Drop citations from simulated probes (`probe.mode === "demo"` / `simulated`).
  3. Add a one-time clean-up in the SQLite migration that deletes outreach rows whose `last_scan_id` belongs to a demo-mode scan, where the status is still `discovered` and there are no notes. Keep anything the user edited (status `pitched` or notes present).
  4. Make the example scan (`kova-sandbox`) read-only for outreach: never write rows for it.
- **Test:** a demo-only scan's Outreach tab shows the empty state and never lists the brand's own domain.

### R4: Small. The modal prefills the redirected URL, not what the user typed
"Fix these in the workspace" for `stripe.com` prefills **`https://stripe.com/in`**. That's the server's regional redirect, taken from `final_url`.
**Fix:** pass the URL the user typed in the link (`Hero.tsx`), or the origin of `final_url` (`https://stripe.com`).

### R5: Small. The scan modal title and engine buttons promise more than the account has
"Run Multi-Engine AISEO Scan" offers Perplexity Sonar and OpenAI Web Search as selectable buttons, but no keys are configured and the free plan allows Gemini only.
**Fix:**
- Disable engines without a key or plan entitlement, with a one-line reason ("Add key" / "Starter plan").
- Rename the title to "Run a scan".
- Prefill **Industry** from the detected category when the quick audit provides one.

### R6: Optional. Copy and polish
- **Hero illustration:** if the word count matters, slim the illustrated page (drop the two FAQ rows and the footer row). It also makes the lens tour shorter.
- **Point cloud:** on phones the formed word is dense. Consider 1,200 points and a slightly larger font on narrow screens.
- **Something deleted `frontend/.next-preview` right after each build, in two rounds out of three.** Something in the workspace, an IDE task or another agent, is cleaning it up. That doesn't affect users, but anyone following the preview-build rule in `IMPROVEMENT_PLAN.md` §0 will hit it. Either start the server in the same command as the build, or find what's deleting the folder.

---

## 3. Improvement plan for the next round

| Step | What | Files | Done when |
|---|---|---|---|
| 1 | Map `−1` to null everywhere and hide simulated values in Trends (R1) | `app/repositories/sqlite.py`, `TrendsView.tsx` | No "−1" anywhere; the demo-only Trends view shows readiness/overall only, plus a "Connect engine" note |
| 2 | Side panel empty state (R2) | `NodeInspectorDrawer.tsx` | No mention rate, engine parity or share-of-voice numbers on a demo-only scan |
| 3 | Outreach merge filter and clean-up of simulated rows (R3) | `OutreachBoard.tsx`, migration in `sqlite.py`, sandbox writes in `scan_service.py`/`graph.py` | Own domain never listed. Simulated rows gone from the real database, with user-edited rows kept. No "Kova CRM" row |
| 4 | Prefill the typed URL (R4) | `Hero.tsx` | stripe.com prefills "https://stripe.com" |
| 5 | Engine availability in the scan modal (R5) | `ScanModal.tsx` | Engines without a key or plan are disabled, with a reason |
| 6 | Optional copy trims (R6) | `XRayHero.tsx` | Homepage prose ≤ 550 words |

### Owner decisions still open (unchanged)
1. A hosted free quota of real AI probes, so new users see real visibility instead of "Connect engine". Now that the simulated numbers are hidden, this is the main thing between a first-time user and the product's core value.
2. Whether the scan-complete 3D pull-back should play automatically.
3. Whether to commit this work. Everything since `2c92af9` is still uncommitted: 50+ files across rounds 1-3.

## Acceptance checklist
- [ ] `pytest` passes, with new tests for R1 (no −1 in trends) and R3 (migration keeps edited rows, removes simulated ones).
- [ ] Demo-only brand: no simulated number on Overview, AI Answers (including the side panel), Trends or Outreach.
- [ ] Outreach never lists the brand's own domain, and nothing is written for the example scan.
- [ ] Hero, then "Fix these", prefills the typed URL.
- [ ] No console errors; checked at 1440×900 and 390×844.
