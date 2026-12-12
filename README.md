# OpticGEO — AI Search Visibility & GEO Audit Platform

A modular Python + FastAPI + Gemini platform for **Generative Engine Optimization (GEO)** and **Answer Engine Optimization (AEO)**.

## Architecture

```text
app/
├── main.py                     # FastAPI app factory and lifespan setup
├── core/
│   └── config.py               # Pydantic runtime settings (.env)
├── models/                     # Domain schemas (split by audit, visibility, fixes, scan)
├── providers/                  # Pluggable AI visibility engines (VisibilityProvider protocol)
│   ├── base.py                 # Provider contract + citation/heuristic parsing helpers
│   ├── gemini.py               # GeminiGroundedProvider (Google Search + bounded concurrency)
│   └── demo.py                 # DemoVisibilityProvider (deterministic offline fallback)
├── repositories/               # Persistence abstraction (ScanRepository protocol)
│   ├── base.py                 # Repository contract
│   └── sqlite.py               # SQLiteScanRepository
├── services/                   # Business logic & orchestration (framework-agnostic)
│   ├── auditor.py              # Deterministic technical AI-readiness auditor
│   ├── visibility.py           # Default prompt generation, provider selection, SOV aggregation
│   ├── generators.py           # /llms.txt, JSON-LD, robots.txt, Answer-First rewrites, MD report
│   └── scan_service.py         # ScanService pipeline orchestrator
├── api/                        # Thin HTTP transport layer
│   ├── dependencies.py         # FastAPI Depends() providers
│   └── routes.py               # /api/* endpoints
```

### Extending the Codebase
- **Add another AI engine (e.g., OpenAI or Perplexity):** Implement `VisibilityProvider` in `app/providers/` and wire it in `app/services/visibility.py`.
- **Swap SQLite for Postgres/Supabase:** Implement `ScanRepository` in `app/repositories/` and attach it inside `lifespan()` in `app/main.py`.
- **Run scans from a background worker/cron:** Instantiate `ScanService(settings, repository)` directly without FastAPI.

## Quickstart

### 1. Start the FastAPI Backend (`:8000`)

```bash
cp .env.example .env
# Add your GEMINI_API_KEY in .env (optional: app also works in Demo Mode without a key)

uv sync
uv run uvicorn app.main:app --reload --port 8000
```

### 2. Start the 3D Interactive Frontend (`:3000`)

```bash
cd frontend
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000) for the 3D Citation Constellation, 3D Site X-Ray Stack, and Fix Studio.

## Running Tests

```bash
uv run pytest -v
```

## Deploy with Docker

Copy `.env.example` to `.env` and fill in the required production variables before starting Compose:

- `ENVIRONMENT=prod`
- `AUTH_SECRET` — at least 32 random characters, e.g. `python -c "import secrets; print(secrets.token_urlsafe(48))"`. The server refuses to start in `prod` with a placeholder or shorter secret.
- Leave `ENFORCE_ENTITLEMENTS` unset: plan limits are on automatically in `prod`. Setting it to `false` unlocks every paid feature for all users (the server logs a warning).
- `GEMINI_API_KEY` — Google Gemini API key for live Search grounding (plus optional `PERPLEXITY_API_KEY` and `OPENAI_API_KEY`)
- `APP_BASE_URL` — public origin URL (e.g. `https://app.example.com`) used in password-reset links
- Mailer settings (`RESEND_API_KEY` or `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` / `SMTP_USE_TLS`, plus `EMAIL_FROM`)
- `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` (optional; required only for Stripe checkout & billing webhooks)
- `FORWARDED_ALLOW_IPS` — trusted internal proxy CIDR (`172.28.0.0/16` in Docker Compose)
- `TRUST_CF_CONNECTING_IP` — `true` (default in `.env.example` & Compose for **Cloudflare** edge proxy)

Run the stack behind **Cloudflare** (plus an origin Caddy or Nginx reverse proxy on `127.0.0.1:3000`). The browser sends same-origin `/api/*` requests, which Next.js rewrites to the backend container. **Important security requirement:** firewall ports `:80` and `:443` on the host strictly to Cloudflare's published IP ranges (https://www.cloudflare.com/ips/) and never expose `:3000` or `:8000` directly to the public internet—otherwise callers could spoof `CF-Connecting-IP` or `X-Forwarded-For` to bypass rate limits:

- **Cloudflare (default):** keep `TRUST_CF_CONNECTING_IP=true` and allow inbound traffic only from Cloudflare IPs; Caddy/Nginx forwards `127.0.0.1:3000`.
- **Direct Caddy/Nginx (no Cloudflare):** set `TRUST_CF_CONNECTING_IP=false`, use `reverse_proxy 127.0.0.1:3000` (Caddy) or `proxy_set_header X-Forwarded-For $remote_addr;` (Nginx).
- **Local dev (no edge proxy):** run `uv run uvicorn app.main:app --reload --port 8000` without `--proxy-headers` so the raw socket peer address is used directly.

```bash
docker compose up --build -d
```
