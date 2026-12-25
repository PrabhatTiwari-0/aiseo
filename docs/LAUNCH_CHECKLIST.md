# aiseo (OpticGEO) launch checklist

## Local release check · 2026-12-25

This section supersedes the older local status below. Target remains January 5, subject to live checks.

- [x] Python 3.12 suite, 72 tests. TypeScript and production build passed.
- [x] Accessibility across 42 page views, including a shared test report. Both preview images render.
- [x] Sitemap, robots, configurable marketing links and support inbox, noindex for workspace and account routes.
- [x] Daily event counts, local SMTP reset and single-use link, database backup and restore drill on test data.
- [x] Stripe lifecycle simulated, including failed payment, recovery, plan changes and cancellation. Daily scans skip downgraded accounts.
- [x] Docker Compose passed signup, demo scan, sharing, Markdown export, PDF plan enforcement, backup, restore and restart persistence. Monitoring detected the test restart. See deploy/README.md.
- [ ] Verify hosted CI on the pull request.
- [ ] Configure host, public domain, support inbox, email delivery and Gemini. Run preflight and verify live scans, costs and real email delivery.
- [ ] Install cron jobs, verify alerts and off-host recovery, check external uptime and production rate limits.
- [ ] Review terms and privacy, invite beta testers, collect feedback and prepare real sample audits and launch recording.
- [ ] Before charging, confirm delinquency policy, test Stripe end-to-end and verify paid engines and margins.

## Historical plan

Status on 2026-12-14: 53 backend tests pass, `tsc` and the production build clean. Design review (`docs/DESIGN_REVIEW_2026-12-14.md`) P1-P3 implemented and committed; deploy guide drafted in `deploy/`.
Docker compose end-to-end test **passed on 2026-12-12** (Rancher Desktop, arm64). Remaining week 1 items: push the branch, run live scans with a real AI key, confirm D.2/D.3, a real reset email.

**Done 2026-12-14 (design review P1-P3, branch `feat/live-scan-answer-cards`, not pushed yet):**
- Public scorecard `/r/<id>` no longer shows simulated answers as "Mentioned"; one headline number, 5-area breakdown, top 3 fixes, "Check your own site free".
- Share image `/api/scorecard/<id>` works for the first time: the `/api` proxy was catching it before Next's own route, and the image markup crashed the renderer.
- Workspace: one headline score per tab; "Where you lose points" table; content checks as a checklist; "Who AI recommends instead"; highlighted answer quotes with sentiment and the AI's search queries; phone cards on AI answers; one simulated banner per page; Action plan "In plan" column and merged Status/Verify.
- Example report fills every tab (read-only outreach rows, 3-scan trend labelled Example).
- Settings usage meters (scans, AI checks, scheduled brands, reset date); rendering check as raw-vs-rendered bars; monospace only for code, URLs and numbers.
- Orbit view and its dead 3D code removed; Site audit findings rewritten in plain language.
- Deploy: `deploy/` has the production env template, Caddyfile and guide. Real client IP via Caddy from Cloudflare ranges only; forged `X-Forwarded-For` ignored (tested locally with Caddy).

**Done 2026-12-12 (from the external review):**
- Backend crashed at import on Python 3.12 (`-> Settings` annotation); fixed, and CI now pins Python 3.12 to match the Dockerfile.
- Prod refuses to start with a placeholder or short `AUTH_SECRET` (< 32 chars); `.env.example` no longer ships `ENFORCE_ENTITLEMENTS=false` or a usable placeholder secret.
- Tests no longer read the local `.env` (`tests/conftest.py`).
- Hero quick check explains each failure; "site blocked us" is shown as a finding, not a user error.
- Homepage cut to hero, example answer, how it works, pricing, FAQ, CTA; scroll story, SEO/AEO/GEO table and features moved to `/why-geo`.
- Final CTA shows the example report's real before/after (69 to 100, 4 fixes) instead of the particle animation.
- Scroll-story inactive steps readable; signup form first on mobile; workspace score no longer wraps; checklist outreach step only ticks after a real pitch.
Target: public launch **Tue 2027-01-05**. aiseo sessions: Wed 4h, Fri 4h (weeks 1 and 3), Sat 2h.
Marketing (1h/day) runs in parallel; see ../../ROADMAP.md.

## Week 1: unblock and verify
**Wed Dec 9 (4h): decisions and Docker**
- [x] Decide product name: **OpticGEO** (decided 2026-12-12)
- [ ] Confirm daily scans are Growth+ only (D.2)
- [ ] Decide edge: Cloudflare + Caddy (D.3, recommended: README already assumes it)
- [ ] Start Rancher Desktop; `cp .env.example .env`, set `AUTH_SECRET` (32+ chars: `python -c "import secrets; print(secrets.token_urlsafe(48))"`), `GEMINI_API_KEY`
- [x] `docker compose up --build`: backend health green, frontend up (2026-12-12)
- [ ] Push `feat/live-scan-answer-cards` and open a PR. Blocked: the GitHub token needs the `workflow` scope (`gh auth refresh -h github.com -s workflow`) because the branch adds `.github/workflows/ci.yml`
- [ ] Live test with a real `GEMINI_API_KEY`: scan 2-3 real sites and check the measured screens (competitor table, sources into Outreach, "What the AI searched for", measured scorecard and share image). Until now these were only checked with test data

**Fri Dec 11 (4h): end-to-end in Docker**
- [x] Sign up, run a scan, view `/r/<id>`, export Markdown and PDF (PDF locked on lower plans) (2026-12-12, API and browser)
- [x] `docker compose restart`: data persists in the `aiseo_data` volume (restart and full down/up, 2026-12-12)
- [ ] Forgot-password email works (Resend key or SMTP). Endpoint answers correctly in Docker; no mailer key yet, so no email was sent
- [x] Fix whatever breaks: added `.dockerignore` files (frontend build was uploading ~1 GB and copying macOS `node_modules` over the image's)
- [ ] Optional 20 min: NAT64 nit from QA round 6 (`64:ff9b::/96` embedded IPv4 check)

**Sat Dec 12 (2h): rename**
- [x] Apply the chosen name everywhere: site title, logo, nav, auth pages, PDF, Markdown report, Stripe checkout name, README (2026-12-12). Kept on purpose: `aiseo.db`, the `aiseo_data` volume, browser storage keys and the repo/package name, since renaming them loses data or settings
- [x] Re-run tests and tsc (52 pass, tsc clean)

## Week 2: production
**Wed Dec 16 (4h): infrastructure**
- [ ] Buy domain, put it on Cloudflare
- [ ] Choose a host for the compose stack (small VPS), install Docker and Caddy
- [ ] Production `.env` from `deploy/production.env.example`: `ENVIRONMENT=prod`, `AUTH_SECRET`, `APP_BASE_URL`, mailer, `FORWARDED_ALLOW_IPS=172.28.0.0/16`, `TRUST_CF_CONNECTING_IP=false` (Caddy passes the real client IP). Steps in `deploy/README.md`
- [ ] Firewall 80/443 to Cloudflare IP ranges only; never expose 3000/8000

**Fri Dec 18: videogen close-out day** (see ../../videogen/docs/CLOSEOUT_CHECKLIST.md)

**Sat Dec 19 (2h): deploy**
- [ ] `docker compose up --build -d` on the host; smoke test: sign up, scan, export. Build on the server itself: images built on the Mac are arm64, most VPSs are amd64
- [ ] Test two clients get separate rate-limit buckets and a forged X-Forwarded-For is ignored (passed locally with Caddy; repeat on the host)

## Week 3: billing and ops
**Wed Dec 23 (4h): billing**
- [ ] Stripe in test mode: checkout, webhook, plan upgrade, PDF unlock, cancel
- [ ] Decide: launch with paid plans live, or launch free first and turn billing on after feedback
- [ ] Pricing page shows correct currency and limits

**Fri Dec 25 (4h): operations**
- [ ] Nightly backup of the `aiseo_data` volume, plus one tested restore
- [ ] Uptime monitor (free tier) on `/` and the backend health URL
- [ ] Error alerts (email on 5xx or container restart)
- [ ] Privacy and terms pages reviewed; contact email works
- [ ] Analytics (privacy-friendly) on landing page and signup funnel

**Sat Dec 26 (2h): launch assets**
- [x] Share card for public scorecards: brand, headline score and engines checked (2026-12-14)
- [ ] Open Graph image for the marketing pages, sitemap, robots.txt
- [ ] 5-10 sample audits of well-known sites saved as public `/r/<id>` links (outreach and posts)
- [ ] Short screen recording of scan to fix to report (30-60 s)

## Week 4: private beta, then launch
**Wed Dec 30 (4h): beta**
- [ ] Invite 10 people (friends, agencies, founders); feedback form link in the app
- [ ] Watch real scans, note failures, check cost per scan (Gemini quota). Needed before deciding paid plans: Growth includes 500 AI checks for $119/mo

**Fri Jan 1: videogen close-out day**

**Sat Jan 2 (2h): fixes**
- [ ] Fix the top 3 beta issues
- [ ] Final pass: `uv run pytest`, `npx tsc --noEmit`, CI green on GitHub
- [ ] Optional: P2/P3 leftovers from the design review that weren't in scope: Overview sources as the same table as Outreach (top 3 rows), "What it costs you" column for blocked bots, Trends "baseline set" card for 1-2 scans

**Tue Jan 5: launch**
- [ ] Product Hunt, LinkedIn, X, relevant subreddits and communities, direct outreach with sample audits
- [ ] Reply to every comment and signup the same day
- [ ] After launch: log signups, scans, activation and first complaints in `docs/LAUNCH_LOG.md`

## Not doing before launch
Postgres or Redis, more AI engines, prompt libraries, shareable quick-audit links (FIX_SPEC "Not doing now"). Revisit after 15 customer conversations.
