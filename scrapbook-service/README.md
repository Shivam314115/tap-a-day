# Tap a Day — Bespoke Collection Scrapbook Service (FastAPI + Gemini + WeasyPrint)

Stateless, zero-retention microservice that converts a single Tap a Day **Collection** (photos, notes, dates, moods, places, tags, dominant colors) into a **bespoke, print-ready A5 magazine PDF** strictly in memory.

## Security & Resource Limits
- **Max Payload Size:** `MAX_PAYLOAD_BYTES` (default `25 MB`), enforced via ASGI middleware before Pydantic parsing (`413 Payload Too Large`).
- **Rate Limiting:** Sliding-window in-memory limiter keyed by Bearer token or client IP (`RATE_LIMIT_MAX_REQUESTS=12` per `RATE_LIMIT_WINDOW_SEC=60` -> `429 Too Many Requests`).
- **Timeout Guard:** `REQUEST_TIMEOUT_SEC` (default `90s` -> `504 Gateway Timeout`).

## Local Development

```bash
cd scrapbook-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # add GEMINI_API_KEY
uvicorn app.main:app --reload --port 8080
```

> If `GEMINI_API_KEY` is omitted during local dev/tests, the service uses its deterministic HTML/CSS magazine fallback so PDF rendering can be tested offline.

## Production Container (Cloud Run / Fly.io)

```bash
docker build -t tapaday-scrapbook ./scrapbook-service
docker run -p 8080:8080 -e GEMINI_API_KEY=... -e SCRAPBOOK_API_TOKEN=... tapaday-scrapbook
```

## Tests

```bash
cd scrapbook-service
.venv/bin/python -m pytest -v
```
