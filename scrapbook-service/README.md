# Tap a Day — Bespoke Collection Scrapbook Service (FastAPI + Gemini 2.5 Flash + WeasyPrint)

Stateless, zero-retention microservice that converts a single Tap a Day **Collection** (photos, notes, dates, moods, places, tags, dominant colors) into a **bespoke, print-ready A5 magazine PDF**.

## Local Development

```bash
cd scrapbook-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # add GEMINI_API_KEY
uvicorn app.main:app --reload --port 8080
```

> If `GEMINI_API_KEY` is omitted during local dev/tests, the service automatically uses its deterministic HTML/CSS magazine fallback so you can test PDF rendering offline.

## Tests

```bash
pytest -v
```
