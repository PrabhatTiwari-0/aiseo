# AISEO hands-on review, round 2: 7 Dec 2026

This round re-tests every item in `docs/QA_REVIEW_2026-12-07.md` after the fixes, and lists new problems found.

## How it was tested
- **Frontend:** a fresh production build of the current working tree, served on :3001.
- **Backend:** the running dev backend on :8000.
- **Production checks:** a **second backend in production mode** on :8010 (`ENVIRONMENT=prod`), pointed at a *copy* of the database. Security was probed there with real HTTP requests from two registered users and from a signed-out client.
- **Browser:** headless Chrome at 1440×900 and 390×844.
- **Cleanup:** the test scans were deleted afterwards. The real database still holds only the owner's 4 scans.

## Automated checks

| Check | Result |
|---|---|
| Backend tests | 34 pass |
| TypeScript | clean |
| Build | passes |
| Homepage first-load JavaScript | 172 kB (unchanged) |
| Workspace first-load JavaScript | 539 kB → **181 kB** |
| Runtime errors | none in either browser |
| Favicon | fixed |

The rules in `docs/IMPROVEMENT_PLAN.md` §0 still apply.

---

## 1. Status of last round's items

### Critical (security and billing)

| # | Item | Status | Evidence (production mode, :8010) |
|---|------|--------|------------------------|
| C1 | Free plan upgrades | ✅ Fixed | `POST /billing/upgrade` returns 403 in production, and the user stays on the free plan |
| C2 | Anyone can delete scans | ✅ Fixed | Another user or a signed-out client gets 404. The owner gets 204 |
| C3 | Side routes skip the ownership check | ⚠️ **Mostly fixed. See N1** | `/graph`, `/actions`, `PATCH /actions`, `/verify`, `/report.md`, `/report.pdf` and `/public` all return 404 to other users and signed-out clients. **`/probe` is still broken** |
| C4 | Signed-out visitors see every scan | ✅ Fixed | `/scans`, `/brands`, `/trends` and `/outreach` return `[]` and leak nothing |
| C5 | Unsafe production defaults | ⚠️ **Mostly fixed. See N2** | Production turns entitlements on, and startup refuses the default secret. Signed-out scans stop after 5, **but `POST /scan` reports it as 502** |

### Bugs

| # | Item | Status |
|---|------|--------|
| B1 | Stale result after a failed audit | ✅ Fixed |
| B2 | Non-URL message | ✅ Fixed ("That doesn't look like a web address.", 400) |
| B3 | Long H1 overflows the X-ray card | ❌ **Not fixed.** On stripe.com the H1 still runs off the card and the right-hand values are gone. New: the last row (`/llms.txt`) is cut off at the bottom of the card for every site |
| B4 | Hero layout jump | ✅ Fixed (0px shift) |
| B5 | Jargon in issue chips | ⚠️ **Mislabelled.** See N4 |
| B6 | Simulated visibility counted as real | ⚠️ **Partly fixed.** New scans score correctly (overall equals readiness, `visibility_score` is null). Remaining problems are in N5 |
| B7 | Demo engine invents CRM competitors | ⚠️ The competitors are fixed ("Competitor A/B/C"), **but the questions now read "What are the best this category options…"**. See N6 |
| B8 | Own domain listed in outreach | ✅ Fixed for new scans. **Old rows remain:** spendsmate.com is still in spendsmate's outreach list |
| B9 | Outreach rows survive scan deletion | ✅ Fixed (cascade added, plus `DELETE /outreach/{id}`) |
| B10 | Conflicting "▲ 0" change chip | ✅ Fixed ("= no change since 11-30") |
| B11 | Top bar wraps to two rows | ✅ Fixed (one 49px row on every tab, with an Export ▾ menu) |
| B12 | Engines the scan never used | ✅ Fixed |
| B13 | Robots PASS shown with "Fix:" | ✅ Fixed |
| B14 | `?url=` stays in the address bar | ❌ **Regressed.** See N3 |
| B15 | Mobile menu doesn't cover the page | ❌ **Regressed, now worse.** See N7 |
| B16 | Missing favicon | ✅ Fixed |

### Design targets

| Target | Before | Now | Goal |
|---|---|---|---|
| Homepage words | 952 | 853 | ≤ 500 ❌ |
| Desktop page height | 8,077px | 7,016px | ≤ 6,500 ❌ |
| Phone page height | 11,440px | 9,551px | ≤ 9,000 ❌ |
| Pricing words | 259 | 154 (snap carousel on phone ✅) | ≤ 130 ❌ |
| Why GEO height | 3,123px | 2,358px | ≤ 2,200 ≈ |
| Workspace Overview | ~205 words above the fold, score shown 3 times | Compact header, "Do this next" at y≈230. Scan form and What-if moved off Overview ✅ | ✅ |
| Phone Overview "Do this next" | ~2 screens down | y=335 ✅ | ✅ |
| Footer "Architecture" column | present | replaced by Company ✅ | ✅ |
| Point cloud before it forms | dark-green bar | three separate grey clusters ✅. The labels sit on top of the dots | ≈ |

**Overall:** about 75% of last round's list is done properly. The workspace in particular is much calmer. What's left is a few serious backend bugs, two regressions, and the copy-length targets.

---

## 2. New problems found this round

### N1: Critical. A follow-up probe wipes the scan's owner, so anyone can read it and the owner loses it
- **Reproduce (production mode):**
  1. User A runs a scan.
  2. Anyone, signed in or not, calls `POST /api/scans/{id}/probe` with `{"prompt": "…"}`.
  3. The call returns 200 **with the full report**.
  4. After that, `scans.user_id` for the scan is `''`. Any signed-out client can `GET` it, and User A's `DELETE` returns 404.
  5. The same thing happens when the **owner** probes their own scan.
- **Cause:** there are two problems.
  1. The ownership check passes because the probe re-saves the scan. `service.probe_followup` → `repo.save` uses `INSERT OR REPLACE INTO scans (...)` without `user_id`/`is_public`, which resets them to their defaults.
  2. Every later check then sees an unowned scan.
- **Fix:**
  - In `app/repositories/sqlite.py` `save()`, use an upsert that keeps the existing values: `INSERT … ON CONFLICT(id) DO UPDATE SET <data columns only>`. Never touch `user_id`/`is_public` on update.
  - The same pattern may exist anywhere else `save()` is called after creation (verify, action status). Check every call site.
- **Test:** the owner probes their scan; `user_id` is unchanged, and other users and signed-out clients still get 404.

### N2: Important. `POST /scan` turns the 429 limit into a 502
- In `routes.py` `run_scan`, `_enforce_scan_entitlements` raises `HTTPException(429)` inside a `try` whose final `except Exception` re-raises it as `502 "Scan execution failed: 429…"`.
- **Fix:** add `except HTTPException: raise` before the generic handler. The streaming route is fine.
- **Also:** `_ANON_IP_USAGE` is an in-memory dict. It resets on every restart and isn't shared between workers. That's fine for one worker, but note it in deployment docs, or store it in SQLite.
- **Test:** the 6th signed-out `POST /scan` in a day returns 429.

### N3: Important (regression). "Fix these in the workspace" from the hero no longer starts anything
- `/workspace?url=https://example.com` now loads the user's **latest unrelated scan** (spendsmate). The URL-sync effect deletes `url`, and no form is shown.
- **Cause:** `QuickScanForm` (the only component that reads `?url=`) now renders only inside `FirstAuditView`, which appears only when there are no scans.
- **Fix:** in `workspace/page.tsx`, when `url` is present on load:
  1. Open `ScanModal` (`setScanModalOpen(true)`).
  2. Pass the URL and a guessed brand as initial values; `ScanModal` needs a `prefill` prop or a store field.
  3. Don't auto-load the latest scan behind it, or load it but keep the modal on top.
  4. Remove `url` from the query string only after the modal reads it.
- **Test:** the hero X-ray on stripe.com, then "Fix these in the workspace", gives a modal with "https://stripe.com" and brand "Stripe".

### N4: Important. Hero issue chips mislabel issues
- In `components/marketing/Hero.tsx` `shortIssueLabel`, the check `l.includes("js")` matches "**js**on-ld". So "No valid JSON-LD structured data found" and "Partial JSON-LD schema coverage" both appear as **"Content needs JavaScript"**. On example.com that chip shows twice (−25 and −20).
- **Fix:**
  - Check JSON-LD/schema **before** JavaScript, and match whole words (`/\bjavascript\b|\bjs\b|raw html/`).
  - Better: have `/audit/quick` return a stable `code` per issue (`rendering`, `schema`, `llms`, `crawlers`, `content`) and map codes to labels.
  - Add a small unit test for the mapping.

### N5: Important. Simulated visibility still shown in places
- For a new demo-only scan, `visibility_score` is null, but:
  - **Overview** shows a ring labelled "DEMO VIS. **0**/100". A zero reads as a real failure. Replace the ring with a dashed placeholder: "Visibility: connect an AI engine", plus an "Add key" link.
  - **The scan-complete card** (`LiveScanView`) says "**Visibility /100 (55% of score)**" with a blank number, and "came up in 1 of 3 buyer questions", which is a simulated claim. When the scan is simulated, say "Site readiness 23/100. AI answers are simulated. Connect an engine to measure visibility."
  - **Share of voice** ("QAModalCo is #4 of 4") and **Who AI recommends, question by question** still render simulated data as facts. Hide both behind the same "connect an engine" empty state, or label the whole Details block "Simulated preview" with a muted tint.
- **Old scans saved before the fix** (both spendsmate scans, Duck, photon) still show overall 36 with visibility 50. Add a one-time backfill: for scans with `mode == "demo"`, set `visibility_score = null` and `overall = readiness`. That needs `visibility_score` to be nullable in the `scans` table, or the migration has to re-derive it from `report_json`. Also remove the stale outreach rows for the brand's own domain.

### N6: Medium. Generated buyer questions read "the best this category options"
- When no industry is known, the question template inserts the literal "this category".
- **Fix:**
  - Use fallback wording that reads naturally ("What are the best tools for small and growing teams?").
  - Or ask "What do you sell?" in the scan modal (the Industry field exists there) and require it when no category can be inferred.
  - **Test:** no generated question contains "this category".

### N7: Important (regression). The mobile menu is clipped to the header
- On a 390px phone, opening the menu shows only "Why GEO". The other links and both buttons are invisible, and the page shows underneath.
- **Cause:** the header has `backdrop-blur-md`. A `backdrop-filter` makes the header the containing block for `position: fixed` children, so the `fixed inset-0 top-14` panel is sized to the 56px header.
- **Fix:**
  - Render the panel through a portal (`createPortal(…, document.body)`).
  - Or move it outside `<header>`.
  - Or drop `backdrop-blur` while the menu is open.
- **Test:** open the menu at the bottom of the page. Every link is visible, and the point (195, 780) belongs to the menu.

### N8: Small
- **X-ray card (B3 plus clipping):** give rows `min-w-0` with `truncate` on the label text, put values in a fixed right column, and fix the grid row sum so the last row isn't clipped (it was 306px before the live rows were added).
- **Point cloud:** cluster labels ("Competitor A/B/C") overlap the dots. Place the labels under each cluster.
- **Phone point cloud:** the caption reads "YourBrand · shortlisted" while the points are still scattered. Show it only after the formation finishes.
- **Action Plan** still mentions Perplexity/OpenAI in its copy on a Gemini-only scan. That's fine if it's only BYOK help text; otherwise apply the B12 rule.

---

## 3. Improvement plan for the next round

**Order:** N1 → N2 → N7 → N3 → N4 → N5 → N6 → N8 → copy targets.

| Step | What | Files | Done when |
|---|---|---|---|
| 1 | Upsert that keeps `user_id`/`is_public` (N1) | `app/repositories/sqlite.py`, every `save()` caller | New test: owner probe or verify keeps ownership; others get 404 |
| 2 | Pass 429 through (N2) | `app/api/routes.py` `run_scan` | Test: the 6th signed-out scan in production returns 429 |
| 3 | Mobile menu portal (N7) | `components/layout/Navbar.tsx` | Phone: every menu item visible and nothing showing through |
| 4 | Prefill `?url=` into the ScanModal (N3) | `app/workspace/page.tsx`, `components/hud/ScanModal.tsx`, store | Hero, then "Fix these", gives a prefilled modal |
| 5 | Issue codes and correct labels (N4) | `/audit/quick` response, `Hero.tsx` | JSON-LD shows "No structured data"; no duplicate labels |
| 6 | Visibility empty states and a backfill for old scans (N5) | `OverviewView`, `LiveScanView`, `ShareOfVoice`, `PromptBrandGrid`, `sqlite.py` migration | No simulated number appears as a fact anywhere, and old demo scans show overall = readiness |
| 7 | Question wording (N6) | Prompt generation in `app/services/visibility.py` / `scan_service.py` | No "this category" in any generated question |
| 8 | X-ray card rows and point-cloud labels (N8) | `XRayHero.tsx`, `CitationCloud.tsx` | stripe.com values visible, last row not clipped |
| 9 | Copy cuts to hit the targets | `FAQSection` (answers ≤ 40 words, 166 → ≤ 110), `FeaturesSection` (137 → ≤ 90), `GeoStory` step bodies (≤ 14 words each), `PricingSection` (154 → ≤ 130), hero paragraph | Homepage ≤ 500 words, ≤ 6,500px desktop, ≤ 9,000px phone |

### Still waiting on the owner's decision (unchanged from round 1, P4)
1. A hosted free quota of real AI probes, so new users see real answers. Today every visibility number in the product is simulated unless a key is set.
2. Whether the scan-complete 3D pull-back should play automatically.

## Acceptance checklist
- [ ] `pytest` passes, with new tests for N1, N2, N4 and N6.
- [ ] Production-mode probe, run against a database copy with two users and a signed-out client, shows every `/scans/{id}/*` route returning 404 to non-owners, including after a probe.
- [ ] Hero → stripe.com → "Fix these in the workspace" opens a prefilled scan modal.
- [ ] Phone menu fully visible.
- [ ] Demo-only scan: no visibility number, share of voice or question grid presented as fact, and old demo scans are re-scored.
- [ ] Homepage word count, height and Pricing targets above are met.
- [ ] No console errors.
- [ ] Test scans and outreach rows cleaned up afterwards.
