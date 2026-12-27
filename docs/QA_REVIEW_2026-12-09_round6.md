# QA Review — Round 6 (re-test of the Round 5 findings)

**Date:** 2026-12-09
**Scope:** Antigravity's fixes for N-1 to N-4 and the minor item in `docs/QA_REVIEW_2026-12-09_round5.md`.
**Verdict:** All four findings are fixed and verified, two of them with live experiments rather than unit tests alone. No new blocking issues. **The only remaining pre-deploy gate is the Docker compose test**, which still can't run because the Docker daemon isn't started.

| Check | Result |
|---|---|
| `uv run pytest` | ✅ 49 passed (was 47) |
| `tsc --noEmit` | ✅ clean |

---

## Results

### N-1 Chrome loopback bypass: ✅ FIXED (live-verified)
`--proxy-bypass-list=<-loopback>` is set at [js_diff.py:195](../app/services/js_diff.py#L195).

**Experiment:**
1. A local page tried to reach a local listener five ways: `<img>`, `<iframe>`, `fetch()`, a JS redirect, and the favicon.
2. It ran through the real `diff_raw_vs_rendered` with real headless Chrome. Only the landing page's port was allow-listed; everything else went through the real validator.

| Run | Hits on the local service | Result |
|---|---|---|
| Fixed flag, target `127.0.0.1` | **0** | `checked=False`, "Redirected to a non-public address." |
| Fixed flag, target `localhost` | **0** | same |
| Fixed flag, target `[::1]` | **0** | same |
| **Control** (old empty flag) | **5**: `/a`, `/af`, `/ax`, `/ar`, `/favicon.ico` | rendered normally |

The control proves the test would catch the bug, and that the fix closes it.

*Note:* the new unit test (`test_js_diff_passes_loopback_proxy_flag_and_blocks_loopback_redirect`) only checks that the flag is passed and that the proxy rejects a loopback GET. That is a reasonable CI guard, since CI may not have Chrome. The experiment above is the real behavioural proof.

### N-2 X-Forwarded-For trust: ✅ FIXED (config, plus uvicorn behaviour verified; Docker not run)
**Changes:**
- `docker-compose.yml` now defines network `app` with subnet `172.28.0.0/16`, and both services are attached to it.
- The backend sets `FORWARDED_ALLOW_IPS=${FORWARDED_ALLOW_IPS:-172.28.0.0/16}`, and the `Dockerfile` default matches.
- `.env.example` is updated.
- The README deploy section requires an edge proxy and documents Caddy (overwrites XFF by default) and Nginx (`$remote_addr`).

**uvicorn 0.54 check:** I ran the backend with a CIDR trust list (`127.0.0.0/8`) and sent forged header chains:

| `X-Forwarded-For` sent | Client IP the backend saw |
|---|---|
| `1.2.3.4, 127.0.0.5` | `1.2.3.4` |
| `6.6.6.6, 1.2.3.4` (forged entry on the left) | `1.2.3.4` |
| `6.6.6.6, 1.2.3.4, 127.0.0.9` | `1.2.3.4` |

CIDR trust works, and forged left-hand entries are ignored.

**The request chain in compose:**
1. The edge proxy sets XFF to the real client IP.
2. Next.js appends its peer, which is the Docker gateway `172.28.0.1` and is trusted.
3. The backend skips trusted entries and gets the real client IP.

So the per-client rate limit holds, and every user no longer shares one bucket.

*Info:* because uvicorn takes the rightmost untrusted entry, Nginx's `$proxy_add_x_forwarded_for` would actually be safe too. The README's stricter `$remote_addr` advice is fine to keep.

### N-3 CGNAT / non-global addresses: ✅ FIXED
`_is_public_ip()` now unwraps IPv4-mapped IPv6, then requires `is_global and not is_multicast`. It is used in both places. A new test, `test_quick_audit_blocks_cgnat_and_alibaba_metadata_urls`, passes.

**Probed live.** Blocked:
- `100.100.100.200`, `100.64.0.1`, `[::ffff:100.64.0.1]`
- `[2002:7f00:1::]` (6to4 → 127.0.0.1), `[2001::1]` (Teredo)
- `192.0.0.170`, `198.18.0.1`, `0.0.0.0`, `[fc00::1]`, `224.0.0.1`

`example.com` is allowed.

- **Nit (low, optional):** `[64:ff9b::7f00:1]` (NAT64 → 127.0.0.1) is still allowed, because Python treats `64:ff9b::/96` as global. It's only exploitable on an IPv6-only host behind a NAT64 gateway that translates to non-global IPv4, and RFC 6052 says gateways must not. If you want belt-and-braces: for addresses in `64:ff9b::/96`, extract the embedded IPv4 (`ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF)`) and check it too.

### N-4 Crawler weighting: ✅ FIXED
- Weights: Googlebot 6, Bingbot 4, OAI-SearchBot 3, PerplexityBot 2, Claude-SearchBot 2, the three `*-User` bots 1 each (total 20).
- If Googlebot or Bingbot is blocked, the crawler score is capped at 10.
- A path-only block costs 5.
- There is a single source of truth: `score_technical_readiness` sums `readiness_components`. Tests assert 10/20 when only Googlebot or only Bingbot is blocked.

**Real site:** theverge.com moved from 63 to **68**. It blocks ChatGPT-User, PerplexityBot, Perplexity-User, Claude-SearchBot and Claude-User (weight 7 of 20), so its crawler score is 13/20 instead of 8/20 under equal weights. That's intended: Google, Bing and OAI-SearchBot are still allowed. The critical finding still lists the blocked bots.

### Minor: pluralization ✅ FIXED
"1 AI search bot blocked" / "N AI search bots blocked", in both the finding title and the component summary.

---

## Still open before public launch
1. **Docker compose end-to-end** (spec P0-4, plus N-2 under real Docker networking). Start Docker or Rancher Desktop, then check:
   - `docker compose up --build`: backend health turns green, then the frontend starts.
   - Sign up, run a scan, export.
   - Restart the stack: data persists in the `aiseo_data` volume.
   - Behind Caddy: two clients get separate rate-limit buckets, and a forged XFF is ignored.
2. **Owner decisions** from FIX_SPEC section D, if not yet made: product name (OpticGEO vs AISEO), daily schedules on Growth+, and Cloudflare vs Caddy at the edge.
3. Optional: the NAT64 nit above.
