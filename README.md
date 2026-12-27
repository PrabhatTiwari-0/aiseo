# OpticGEO — AI Search Visibility & GEO Audit Platform

OpticGEO shows whether ChatGPT, Perplexity and Gemini can read a website and recommend it, then gives copy-paste fixes and re-checks them live. It covers **Generative Engine Optimization (GEO)** and **Answer Engine Optimization (AEO)**.

- **Backend:** Python 3.12 + FastAPI + SQLite (`app/`)
- **Frontend:** Next.js marketing site and workspace (`frontend/`)

## Architecture

```text
app/
├── main.py                     # FastAPI app factory, lifespan, production safety checks
├── core/
│   ├── config.py               # Pydantic runtime settings (.env)
│   ├── auth.py                 # Accounts and access tokens
│   └── entitlements.py         # Plan limits and paid-feature checks
├── models/                     # Domain schemas (audit, visibility, fixes, scan, outreach)
├── providers/                  # Pluggable AI visibility engines (VisibilityProvider protocol)
│   ├── base.py                 # Provider contract + citation/heuristic parsing helpers
│   ├── gemini.py               # Gemini with Google Search grounding
│   ├── perplexity.py           # Perplexity search answers
│   ├── openai_search.py        # OpenAI web search answers
│   └── demo.py                 # Simulated answers when no engine is connected (always labelled)
├── repositories/               # Persistence abstraction (ScanRepository protocol)
│   ├── base.py                 # Repository contract
│   └── sqlite.py               # SQLiteScanRepository
├── services/                   # Business logic & orchestration (framework-agnostic)
│   ├── auditor.py              # Technical AI-readiness audit (crawlers, rendering, schema, llms.txt, content)
│   ├── js_diff.py              # Headless-Chrome raw vs rendered comparison (behind an SSRF guard proxy)
│   ├── visibility.py           # Buyer-question generation, engine selection, share-of-voice
│   ├── scoring.py              # How the overall score combines readiness and visibility
│   ├── action_plan.py          # Prioritised fixes with effort, points and live verification
│   ├── generators.py           # /llms.txt, JSON-LD, robots.txt, answer-first rewrites, Markdown report
│   ├── pdf_exporter.py         # PDF report (Growth and Agency plans)
│   ├── graph.py                # Citation graph and the example report
│   ├── scheduler.py            # Recurring scans
│   ├── mailer.py               # Password-reset email (Resend or SMTP)
│   └── scan_service.py         # Scan pipeline orchestrator
├── api/                        # Thin HTTP transport layer
│   ├── dependencies.py         # FastAPI Depends() providers
│   └── routes.py               # /api/* endpoints
```

### Extending the Codebase
- **Add another AI engine:** Implement `VisibilityProvider` in `app/providers/` and wire it in `app/services/visibility.py`.
- **Swap SQLite for Postgres:** Implement `ScanRepository` in `app/repositories/` and attach it inside `lifespan()` in `app/main.py`.
- **Run scans from a background worker:** Instantiate `ScanService(settings, repository)` directly without FastAPI.

## Quickstart

### 1. Start the backend (`:8000`)

```bash
cp .env.example .env
# Optional: add GEMINI_API_KEY (and PERPLEXITY_API_KEY / OPENAI_API_KEY) in .env.
# Without keys, AI answers are simulated and clearly labelled "Simulated".

uv sync
uv run uvicorn app.main:app --reload --port 8000
```

### 2. Start the frontend (`:3000`)

Use Node.js 22.12 or later. Docker and CI use Node 22.

```bash
cd frontend
npm ci
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000). The homepage runs a free quick check; `/workspace` holds full scans (overview, AI answers, site audit, action plan, outreach, trends). The example report is at `/workspace?scan=kova-sandbox`.

## Running Tests

```bash
uv run pytest -v
```

## Deploy with Docker

Production runs as **Cloudflare → Caddy → Next.js → FastAPI** on one small server. Step-by-step setup, the Caddy config and a production settings template are in [deploy/](deploy/README.md).

Key rules:

- Use [deploy/production.env.example](deploy/production.env.example) as `.env`. `AUTH_SECRET` must be at least 32 random characters (the server refuses to start in `prod` otherwise). Leave `ENFORCE_ENTITLEMENTS` unset: plan limits are on automatically in `prod`.
- Visitor IPs drive the rate limits. Caddy resolves them (trusting Cloudflare's header only from Cloudflare's ranges); the backend trusts `X-Forwarded-For` only from the Docker network (`FORWARDED_ALLOW_IPS=172.28.0.0/16`) with `TRUST_CF_CONNECTING_IP=false`.
- Never expose `:3000` or `:8000` publicly (Compose binds them to `127.0.0.1`), and firewall `:80`/`:443` to Cloudflare's ranges.
- Local dev has no proxy in front: run `uv run uvicorn app.main:app --reload --port 8000 --no-proxy-headers` if you want the raw socket address.

```bash
cp deploy/production.env.example .env   # then fill it in
docker compose up --build -d
```
