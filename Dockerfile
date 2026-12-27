FROM python:3.12-slim

WORKDIR /app

RUN pip install --no-cache-dir uv

COPY pyproject.toml uv.lock* README.md ./
COPY app ./app

RUN uv sync --frozen --no-dev || uv sync --no-dev
RUN mkdir -p /app/data

EXPOSE 8000

CMD uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips="${FORWARDED_ALLOW_IPS:-172.28.0.0/16}"
