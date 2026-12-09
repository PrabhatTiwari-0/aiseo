# QA review round 4: the new screens, used end to end

**Date:** 2026-12-08
**Checks:** the implementation of [PRODUCT_EXPERIENCE_ARCHITECTURE.md](PRODUCT_EXPERIENCE_ARCHITECTURE.md) and [MARKET_RESEARCH_SEO_AEO_GEO.md](MARKET_RESEARCH_SEO_AEO_GEO.md) §5.1
**For:** Antigravity (fix list) and the owner (summary)

## How this was tested

- **Production build** on port 3001.
- **Backend** in **prod mode** on port 8010, running against a **copy** of the database. The real DB was not touched: it still has 4 scans and 0 users.
- **Headless Chrome walkthrough as a brand-new user:**
  1. Home → X-ray → `/signup?url=example.com` → create account.
  2. 4-step scan wizard → live scan.
  3. Every workspace tab → answer drawer → Settings → Share.
  4. Sign out → wrong password → `/forgot-password` → sign in with an upper-case email.
  5. Example report.
  6. All public pages at 1440×900 and 390×844.
- **Automated checks:** backend tests 38/38 pass; `tsc --noEmit` is clean.

---

## Summary

The plan was mostly implemented, and the public side looks good:
- **New pages:** pricing, login, sign-up, password reset, privacy, terms, the public report page and settings.
- **Home page:** the proof section and the SEO/AEO/GEO table.
- **Pricing:** now matches the backend, and the fake API / white-label claims are gone.
- **Onboarding:** the 4-step wizard, the getting-started checklist, and the example-report guard.
- **Quality:** no console errors on any public page, and no sideways scroll at phone width.

**But signed-in use is broken in a way the demo hides.** Two bugs hide each other:

1. **Scans run from the app are never saved to the user** (B1). After a reload, the user's scans are gone. Their usage never counts, so the Free plan's 5-scan limit isn't enforced. Anyone with the scan ID can open the scan without signing in.
2. **Seven API helpers and both export links send no login token** (B2). They only work today *because* of B1: unowned scans are open to everyone. Fix B1 alone and the Action plan, Verify, Outreach, Trends and PDF export all break for signed-in users.

**Fix B1 and B2 together, in one change.**

---

## What passed

| Area | Result |
|---|---|
| Home | New subline. "This is what AI tells your buyers" example answer, labelled "Example answer". SEO/AEO/GEO table. Outcome-named "How it works" steps. FAQ adds SEO/AEO/GEO, engines, guarantees and competitors. Footer: Privacy and Terms are real pages |
| Navbar | Product ▾ / How it works / Pricing / Example report / Sign in / "Check my site →", as specified |
| Pricing | Reads `/api/billing/plans`, with a typed fallback. Numbers match `entitlements.py`. Has the "What's an AI check?" explainer and a billing FAQ. No REST API or white-label claims. Mobile carousel starts on Growth |
| Sign-up | `?url=` runs the X-ray and shows it in the right panel. The URL carries into wizard step 1, which is pre-filled with `example.com`, brand name "Example" |
| Login | Wrong password: inline "Invalid email or password." Upper-case email still signs in. Signing in reopens the last scan |
| Password reset backend | HMAC-signed, `purpose`-scoped, 15-minute token bound to the password hash, so it works only once. Access tokens reject reset tokens. Doesn't reveal whether an email has an account. Well built |
| Wizard | Site → Competitors → Buyer questions → Engines. "Requires Starter / Growth plan" locks. Clear simulated notice. Scan finished in 15 s |
| Overview | Simulated banner + "Connect engine". "Overall uses readiness only". "Mentioned in" tile with a Simulated pill. 5-step Getting started checklist |
| AI answers | KPI row, filters, table. The drawer has "Why you were left out", sources, and "Simulated answers aren't added to outreach" |
| Site audit | 5 layer cards. "What AI crawlers see" panel. "Compare (Growth plan)" lock. "Open fix in action plan" |
| Sidebar engines | Status rows that link to `/workspace/settings#engines` (no longer a fake filter) |
| Example report | "Example report · Run your own" in the top bar. **Add target is disabled** |
| Public report | `/r/[id]` is `noindex`. The share endpoint flips `is_public`, and `/api/scans/{id}/public` returns the scorecard |

---

## Fix list

### B1 · P0 · Streamed scans never get an owner or count against the quota

**Where:** `app/api/routes.py`, in the `/scan/stream` event generator (about line 529).

The route waits for an event named `"done"`:
```python
if event_name == "done" and user:
```
But `ScanService.stream_scan` never sends `"done"`. Its final event is named `"scan_complete"`, with `{"report": {...}, "graph": {...}}`. So `assign_scan_owner`, `assign_outreach_owner` and `increment_usage` **never run** for scans started from the UI. The UI always uses the streaming endpoint.

**What I saw, as a new Free user who had just run one scan:**
- **The scan has no owner:** `GET /api/scans` with the user's token returns `[]`. In the DB, the scan row has `user_id = ''`.
- **Reloading loses the scan:** reloading `/workspace` (or any tab) shows "Run your first audit" again. The scan is lost from the user's point of view.
- **The quota never counts:** `GET /api/auth/me` returns `scans_used_this_month: 0`, and Settings shows "0 of 5 monthly scans used". **The Free and Starter limits are never enforced** on the real UI path.
- **Anyone can open it:** `GET /api/scans/<id>` with **no token** returns **200**, so a signed-in user's scan is readable by anyone who has the ID.

**Fix:**
- Match `"scan_complete"`, and read the report ID from `data["report"]["id"]`. The existing code already reads it that way.
- Count usage the same way the non-streaming `/scan` does: `len(report.visibility.prompt_results)`, not `len(payload.prompts) or 3`.

**Acceptance:** a new test in `tests/test_api.py` that, in prod mode with a token:
1. streams a scan;
2. checks that `GET /api/scans` lists it;
3. checks that `/auth/me` shows `scans_used_this_month == 1`;
4. checks that a request with no token gets 404 on `GET /api/scans/{id}`.

### B2 · P0, ship with B1 · API helpers and export links without the login token

**Where:** `frontend/src/lib/api.ts`. These helpers call endpoints that check ownership, but send no `Authorization` header:

| Helper | What breaks once scans have owners |
|---|---|
| `fetchActionPlan` | **Action plan tab:** "Couldn't load the action plan: Scan report not found." (seen in this run). **Overview "Biggest wins"** falls into its `catch` and shows **"All technical readiness checks are passing."** for a site scoring 23/100 with 4 failing checks |
| `setActionDone`, `verifyActions` | Mark done / Verify fail |
| `fetchOutreach`, `createOutreach` | The outreach list comes back empty; adding a target fails or saves with no owner |
| `fetchBrandTrends` | Trends get no history |
| `probeFollowupPrompt` | Asking a follow-up question fails |

**Also in `TopBar.tsx`:** "Export PDF" and "Export Markdown" are plain `<a href download>` links, so they can't send a bearer token. In this run, `GET /report.md` with no token on an owned scan returned 404.

**Fix:**
1. Use `authHeaders()` in every helper above.
2. Make Export call `fetch` with auth headers, then save the result as a downloaded file.
3. In `OverviewView`, show an error state when loading the action plan fails, never the "all passing" message. Only show "all passing" when the plan loads and has zero open items.

**Acceptance:**
- After B1 and B2, a signed-in user's own scan shows 4 Action plan items, Overview lists 3 biggest wins, and PDF/MD downloads.
- A `grep` for `fetch(` in `lib/api.ts` finds no helper for an owned resource without `authHeaders`.

### B3 · P1 · Password reset can't finish in production

`/auth/forgot-password` returns the reset token only when `ENVIRONMENT=dev`. Nothing sends an email. In prod, the user sees "If an account exists for that email, reset instructions are ready." and then nothing arrives. Settings' **"Change password"** button links to the same dead end.

**Fix:**
- Send the link `/forgot-password?token=…` by email. Use a transactional email provider (Resend, Postmark or SMTP), configured with env vars.
- Add `POST /auth/change-password`, which takes the current and new password, for signed-in users in Settings.
- Optional: put a "password changed at" claim in access tokens, so that resetting the password signs out old sessions. Today, 7-day tokens stay valid after a reset.

**Acceptance:**
- In prod mode with a test mailer, the email contains a working link, and the link works only once.
- Settings → Change password works without email.

### B4 · P1 · New tab names fall back to Overview

The spec (§2) named the tabs `answers`, `audit` and `plan`, keeping the old names `constellation`, `xray` and `fixes` as aliases. Only the old names work today. `?tab=answers`, `?tab=audit` and `?tab=plan` silently show Overview.

**Fix:** accept both sets of names, and write the new ones into the URL.

**Acceptance:** every one of the six names opens the right tab.

### B5 · P1 · Two different backend URL settings

- `next.config.ts` rewrites use `NEXT_PUBLIC_API_BASE`.
- `app/r/[id]/page.tsx` fetches server-side from `BACKEND_URL`, which defaults to `http://127.0.0.1:8000`.

A deployment that sets only one of them will show "Scorecard unavailable" for every shared link. That happened in this test, because the preview pointed at 8010.

**Fix:** use one variable (or fall back from one to the other), and check `app/api/scorecard/[id]/route.tsx` too.

**Acceptance:** with only `NEXT_PUBLIC_API_BASE` set to a non-default port, `/r/<shared id>` renders the scorecard.

### B6 · P2 · Copy and consistency

1. **Trends on a user's own first scan** says "No saved scan history for this **example report**." It should say "Run a second scan or schedule weekly re-scans to see trends."
2. **Engine status disagrees across screens.** For a Free user:
   - Settings shows Perplexity and OpenAI as **"Simulated"**;
   - the sidebar shows them as **"Off"**;
   - the wizard says "Requires Starter / Growth plan".

   Use one state everywhere. Suggested: "Locked · Starter" for plan-gated engines, "Simulated" only for engines that will actually produce simulated answers.
3. **Key fields for Free users.** Settings shows API-key inputs to Free users, but bringing your own keys is Growth+ (`allow_byok`). Show them locked, with "Available on Growth".
4. **Outreach on Free** shows the normal board with "Connect engine". The backend gives Free `allow_outreach=False`. Use the locked-preview pattern from spec §8.9: "Available on Starter".
5. **Placeholder competitors.** When the user enters no competitors, simulated answers name "Competitor A/B/C". The AI answers KPI then reads "Top competitor: Competitor A". Hide that tile, or show "Add competitors" instead.
6. **Average rank tile.** "Average rank #1.0" is set in a large monospace font. Use the normal KPI number style, and "#1" without the decimal.
7. **Leftover jargon on the home page.** The features heading still says "Built for interactive AI visibility." and block 01 says "AI citations in 3D space." Use spec §4.5: "See every AI answer".
8. **`/pricing` has no `<h1>`.** The headline is an `<h2>`, which hurts SEO and accessibility.
9. **Footer repeats links.** It lists "Example report" twice, and "Plans" and "Pricing" both go to `/pricing`.
10. **Sign-up layout.** The right panel stops at about x=1296 at 1440 px wide, leaving a grey strip on the right. Make it fill to the edge.

### B7 · P2 · Spec items not built yet

These are not bugs; they are left over from the plan, listed so they don't get lost:
- Sidebar usage meter and nav counts (§3.2). Only Action plan shows a count, and there is no usage meter.
- Overview's featured "What AI says about you" answer, share-of-voice bar and "Where AI gets its sources" (§8.1).
- AI answers grid view, prompts × engines (§8.2). There's an "Orbit" view instead.
- Usage banner at 80% (§9.2). It depends on B1, because usage never counts today.
- Google sign-in (§6, P2).

---

## Order of work

1. **B1 + B2 together**, with the new test. Re-test signed-in use end to end.
2. B3, B4, B5.
3. B6 copy and consistency fixes.
4. B7 when there's time.

After step 1, Claude will re-run this walkthrough (scripts are in the session scratchpad: `r4flow.mjs`, `r4tabs.mjs`).
