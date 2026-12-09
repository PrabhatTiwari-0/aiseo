# QA Review — Round 5 (re-test of FIX_SPEC_2026-12-09)

**Date:** 2026-12-09
**Scope:** Re-test of Antigravity's implementation of `docs/FIX_SPEC_2026-12-09.md`.
**Method:**
- `uv run pytest`: 47 passed. `tsc --noEmit`: clean.
- A prod-mode backend (`ENVIRONMENT=prod`) on :8010, running against a **copy** of the DB.
- A production frontend build (`NEXT_DIST_DIR=.next-preview`) on :3001.
- Live API calls with curl.
- Headless-Chrome checks of the workspace.
- Real audits of theverge.com, linear.app, stripe.com and nytimes.com.

The real `data/aiseo.db` was not touched (still 5 scans, 1 user). All test data lived in the scratch copy.

**Verdict:** All spec items are implemented and behave as specified. Re-testing found **two new P0 security gaps** (N-1 and N-2) and **one P1 gap** (N-3). All three are small changes. Fix them before any public deploy. N-4 is a scoring-design adjustment, and it comes from a weakness in my own spec.

---

## 1. Spec items: results

| Item | Result | Evidence |
|---|---|---|
| P0-1 SSRF via redirects | ✅ PASS | `_safe_get_with_redirects` follows redirects manually (`follow_redirects=False`, max 5 hops) and re-checks every hop. Unit test `test_audit_blocks_ssrf_redirects_and_limits_hops` passes. Blocked live: IPv4-mapped IPv6, decimal and hex IPs, `127.1`, `::1`, `metadata.google.internal`. *(A live open-redirect test was inconclusive because httpbin/httpbingo return 403 to automated clients.)* |
| P0-1b Headless Chrome via guard proxy | ⚠️ PARTIAL | Requests do go through `_SSRFGuardProxy`, but Chrome sends loopback traffic **around** the proxy. See **N-1**. |
| P0-2 `/schedules` | ✅ PASS | Signed-out GET/POST → 401. Internal URL → 400. Free plan + daily → 402. Second brand on Free → 402. Weekly → 201. The scheduler deletes unowned schedules (unit test passes). |
| P0-3 Proxy IP handling | ⚠️ PARTIAL | `--proxy-headers --forwarded-allow-ips` and `TRUST_CF_CONNECTING_IP` are in place. The trust boundary is wrong, though, in both the current topology and the Docker one. See **N-2**. |
| P0-4 Docker | ⏸ NOT RUN | The files look correct on review: build arg `NEXT_PUBLIC_API_BASE`, `BACKEND_URL`, `ENVIRONMENT=prod`, healthcheck, `restart`, ports bound to 127.0.0.1. `docker compose up` was not run because the Docker daemon (Rancher Desktop) isn't running. It needs a re-test, and N-2 changes the compose file anyway. |
| P0-5 PDF export by plan | ✅ PASS | Free PDF → 402. Markdown → 200. Anonymous PDF → 404. Sandbox PDF → 200. In the UI, clicking Export → PDF on a Free plan opens the "Upgrade your OpticGEO plan" modal with the Growth/Agency copy. |
| P1-1 Search vs training bots | ✅ PASS | 8 search bots are scored and 5 training bots are not. The workspace shows "Search & answers (scored)" and "Model training (not scored)" as separate tables (screenshot checked). theverge.com: 5 search bots blocked, named correctly. |
| P1-2 RFC 9309 + key paths | ✅ PASS | 14 robots.txt cases correct, including longest-match precedence, Allow winning a tie, `$` / `*` wildcards, group merging, and path-only blocks on `KEY_CRAWL_PATHS`. |
| P1-3 Weights 20/25/20/5/30 | ✅ PASS | New scans show llms.txt `0/5` and content `x/30`. FAQ copy updated to "5% of Readiness". An older scan (`7a15de0decc8`) still shows llms `0/15`, because the max it stored at scan time is kept. This is correct: its score was computed under the old weights. |
| P1-4 Currency in price-mismatch note | ✅ PASS | (unit test) |
| P2-1 Cache before rate limit | ✅ PASS | The same origin requested 6 times returned 200 every time; cached hits don't use quota. |
| P2-2 Cache size caps | ✅ PASS | `_QUICK_CACHE_MAX_ENTRIES=1000`, `_RATE_COUNTER_MAX_ENTRIES=10000`. |
| P2-3 Prefill survives reload | ✅ PASS | `/workspace?url=prefill-test.example` is stored in `sessionStorage["aiseo.scanPrefill"]`, the URL is cleaned up, and after a reload the inputs are still `prefill-test.example` / `Prefill-test`. (Signed-in users with existing scans land on their latest scan instead, which is fine.) |
| P2-4 Delete `app/static/` | ✅ PASS | |
| P2-5 Pricing/FAQ subpage | ✅ PASS | `_pick_pricing_or_faq_link` fetches through the same SSRF-safe path. |
| P2-6 Async DNS | ✅ PASS | `validate_public_url_async` uses `loop.getaddrinfo`. |
| Real-site sanity | ✅ PASS | theverge 63, linear 70, stripe 85. nytimes returns 403, which is surfaced as a fetch error rather than scored as 0. |

---

## 2. New findings

### N-1 (P0): Headless Chrome skips the SSRF proxy for loopback addresses
**File:** [app/services/js_diff.py:195](../app/services/js_diff.py#L195)

Chrome always sends `localhost`, `127.0.0.1` and `[::1]` **directly**, even when `--proxy-server` is set. An empty `--proxy-bypass-list=` does not turn that off.

**Reproduced:**
1. A public page meta-refreshed (or JS-redirected) to `http://127.0.0.1:8010/api/health`.
2. Chrome fetched it directly, and the backend's JSON appeared in the rendered DOM.

Today the attacker only gets back DOM-diff counts, not the page text. But this is a blind GET to any localhost service: admin panels, Redis HTTP, the backend's own unauthenticated endpoints. And it becomes a full read the moment any rendered text is surfaced.

**Fix:**
```python
"--proxy-bypass-list=<-loopback>",
```
`<-loopback>` removes Chrome's implicit loopback bypass. I confirmed that with this flag the same page is blocked by the guard proxy.

**Acceptance:** Add a test where the target page redirects to `http://127.0.0.1:<port>/` with a local HTTP server listening on that port. The local server must receive **zero** requests.

### N-2 (P0): `X-Forwarded-For` trust lets anyone bypass the rate limit
**Files:** `Dockerfile`, `docker-compose.yml`, `.env.example`, README deploy section.

**Current topology (Next on the same host, `FORWARDED_ALLOW_IPS=127.0.0.1`):**
- Next.js rewrites pass the client's own `X-Forwarded-For` through to the backend.
- The backend trusts it, because the request comes from 127.0.0.1.
- **Verified:** sending `X-Forwarded-For: 6.6.6.6` (then `8.8.8.8`, …) to the frontend made the backend log those IPs, with a fresh rate-limit bucket each time.
- Result: unlimited anonymous quick checks and scans, which also means unlimited paid LLM/API spend.

**Docker topology (by analysis):**
- The frontend container connects from a bridge IP (172.x), not 127.0.0.1.
- So `--forwarded-allow-ips=127.0.0.1` ignores XFF completely, and **every** user shares the frontend container's single rate-limit bucket.
- One busy minute then locks everyone out.

**Fix:**
1. In `docker-compose.yml`, give the internal network a fixed subnet:
   ```yaml
   networks:
     app:
       ipam:
         config:
           - subnet: 172.28.0.0/16
   ```
   Then set `FORWARDED_ALLOW_IPS=172.28.0.0/16` for the backend. uvicorn 0.54 accepts CIDR ranges.
2. The edge proxy must **overwrite**, not append to, `X-Forwarded-For` with the real client address:
   - Caddy's `reverse_proxy` does this by default.
   - Nginx needs `proxy_set_header X-Forwarded-For $remote_addr;`, **not** `$proxy_add_x_forwarded_for`.
   - Behind Cloudflare, use `TRUST_CF_CONNECTING_IP=true` and firewall the origin to Cloudflare's IP ranges.
3. README: state that the frontend must never be reachable except through that edge proxy, and explain why.
4. Development (no edge proxy): don't pass `--proxy-headers` at all, so the socket peer is used.

**Acceptance:**
- In compose behind Caddy: two different real clients get separate buckets.
- A forged `X-Forwarded-For` sent from outside does not change the IP the backend logs.

### N-3 (P1): `100.64.0.0/10` (carrier-grade NAT space) is not blocked
**File:** [app/services/auditor.py:872](../app/services/auditor.py#L872) and [:888](../app/services/auditor.py#L888)

The check `is_private or is_loopback or is_link_local or is_multicast or is_reserved or is_unspecified` misses the carrier-grade NAT range (RFC 6598). That range includes Alibaba Cloud's metadata service at `100.100.100.200`. Tailscale nodes also live there.

**Fix:** Replace the chain with `if not ip.is_global:`, applied in both places and after unwrapping IPv4-mapped IPv6 addresses (`ip.ipv4_mapped`). This also covers any future special-purpose ranges.

**Acceptance:** `http://100.100.100.200/` and `http://100.64.0.1/` are rejected with 400. Existing tests still pass.

### N-4 (P1, design): Blocking Googlebot costs only 2 points
My spec weighted all 8 search bots equally (20 points / 8 bots). So a site that blocks **Googlebot**, which the finding text itself labels critical, still scores 18/20 on crawlers. The score and the finding contradict each other.

**Fix:**
- Weight the bots: Googlebot 6, Bingbot 4, OAI-SearchBot 3, PerplexityBot 2, Claude-SearchBot 2, and 1 each for ChatGPT-User, Perplexity-User and Claude-User. That totals 20.
- Blocking Googlebot or Bingbot on `/` also caps the crawlers component at 10.

**Acceptance:** A robots.txt with `User-agent: Googlebot / Disallow: /` scores ≤ 14/20 and keeps the critical finding.

### Minor
- Finding title "1 AI search bot(s) blocked": pluralize properly ("1 AI search bot blocked" / "3 AI search bots blocked").

---

## 3. Re-test plan for round 6
1. Unit tests for N-1, N-2 (where testable), N-3 and N-4. Then the full suite plus `tsc`.
2. Live run of the N-1 redirect-to-loopback page against a local listener: it must record zero hits.
3. Start Docker Desktop or Rancher Desktop and run `docker compose up --build` behind Caddy. Then check:
   - health turns green;
   - the frontend talks to the backend;
   - signup, then scan;
   - a forged `X-Forwarded-For` is ignored;
   - two clients get separate buckets.
4. Re-audit theverge.com: the crawler score should drop noticeably if Googlebot or Bingbot are among its blocked bots.
