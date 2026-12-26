# Tap a Day — Bespoke Collection Scrapbook Service (FastAPI + Gemini + WeasyPrint)

Stateless, zero-retention microservice that converts a single Tap a Day **Collection** (photos, dimensions/orientations, notes, dates, moods, places, tags, dominant color swatches) into a **boutique, print-ready A5 magazine PDF** strictly in memory.

## API Endpoints
- `GET /health` — Service version (`2.0.0`), Gemini/WeasyPrint dependency status, and payload/rate/timeout limits.
- `POST /v1/scrapbook/plan` — Stage 1: runs Gemini Vision (`GEMINI_MODEL` -> `gemini-3.5-flash-lite` -> `gemini-3.8-flash` on 512px JPEG thumbnails, or deterministic fallback if `GEMINI_API_KEY` is unset) and returns editable Art Direction JSON (cover, focal points, generated captions, paced spreads).
- `POST /v1/scrapbook/render` — Stages 2 & 3: composes & renders user-edited Art Direction JSON + full photos directly to a print-ready PDF without invoking Gemini again (`print_bleed` optional `3mm` + crop marks).
- `POST /v1/scrapbook/generate` — One-step shortcut combining planning and PDF rendering.
- **Zero-Knowledge E2EE Relay (`/v1/relay/*`):**
  - `POST /v1/relay/groups` — Create an ephemeral trip group (max `7 days` TTL).
  - `POST /v1/relay/groups/{group_id}/join` — Register a group peer (max `20` members).
  - `GET /v1/relay/groups/{group_id}` — Fetch live group member names, pending count, and expiry metadata.
  - `POST /v1/relay/groups/{group_id}/upload` — Upload an opaque encrypted blob (`<= 10 MB`) with IV and auth tag metadata (no encryption keys ever reach the server).
  - `GET /v1/relay/groups/{group_id}/pending?member_id=...` — List waiting encrypted transfer IDs for a member.
  - `GET /v1/relay/items/{transfer_id}` — Stream encrypted blob bytes (`X-Relay-IV`, `X-Relay-Auth-Tag` headers).
  - `POST /v1/relay/items/{transfer_id}/ack` — Acknowledge receipt; deletes the blob immediately once all recipients ACK (or when the background sweeper purges expired TTLs).
  - Persists opaque ciphertext + group metadata in WAL-mode SQLite (`RELAY_DB_PATH`, defaulting to `/data/tapaday_relay.db` when writable, else `/tmp/tapaday_relay.db`) so trips survive server idle sleeps/restarts without keeping any plaintext or keys.

## Print Craft & Security
- **Vendored Fonts (`assets/fonts/`):** `Playfair Display`, `Lora`, `Indie Flower`, and `Space Mono` embedded as inline `@font-face` data URIs (`LocalOnlyURLFetcher` blocks all `http://`, `https://`, and `file://` requests).
- **Layout & Pacing:** Global photo deduplication, reserved cover hero, WCAG relative-luminance contrast guards (`get_readable_ink`), `quiet_feature` breather spread alternation, `@page :first`/`:left`/`:right` running folios, SVG paper grain & washi tape, and a Back Cover Colophon.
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

## Production Deployment (Fly.io / Render / Cloud Run)

### Option A: Fly.io (Recommended — includes persistent `/data` SQLite volume for Shared Trips)
```bash
cd scrapbook-service
fly launch --no-deploy --copy-config
fly volumes create tapaday_relay_data --size 1 --region sin
fly secrets set GEMINI_API_KEY=... SCRAPBOOK_API_TOKEN=...
fly deploy
```

### Option B: Render (Blueprint via root `render.yaml`)
Push repo to GitHub, select **New -> Blueprint** in Render, connect the repo (`render.yaml`), and set `GEMINI_API_KEY` and `SCRAPBOOK_API_TOKEN`.

### Option C: Local Docker Container
```bash
docker build -t tapaday-scrapbook ./scrapbook-service
docker run -p 8080:8080 -e GEMINI_API_KEY=... -e SCRAPBOOK_API_TOKEN=... tapaday-scrapbook
```

## Tests

```bash
cd scrapbook-service
.venv/bin/python -m pytest -v
```
