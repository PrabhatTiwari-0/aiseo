# AISEO — AI Search Visibility & GEO Audit Platform

A modular Python + FastAPI + Gemini platform for **Generative Engine Optimization (GEO)** and **Answer Engine Optimization (AEO)**.

## Architecture

```text
app/
├── main.py                     # FastAPI app factory, lifespan setup, static UI mount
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
└── static/                     # Separated frontend assets (index.html, styles.css, app.js)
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

Then open [http://localhost:3000](http://localhost:3000) for the 3D Citation Constellation, 3D Site X-Ray Stack, and Fix Studio (or [http://localhost:8000](http://localhost:8000) for the lightweight static fallback UI).

## Running Tests

```bash
uv run pytest -v
```
