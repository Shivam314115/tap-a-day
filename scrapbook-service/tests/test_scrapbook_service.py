from fastapi.testclient import TestClient

from app.main import SERVICE_VERSION, app, rate_limiter
from app.models import CollectionPhotoPayload
from app.pipeline.html_sanitizer import sanitize_and_hydrate_html

# Tiny valid 1x1 PNG base64
TINY_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW1sAAAAASUVORK5CYII="
)

client = TestClient(app)


def _sample_payload():
    return {
        "collection_id": "col-1",
        "collection_name": "Goa Birthday Trip",
        "edition_subtitle": "Sunset chapters",
        "memories": [
            {
                "id": "m1",
                "date": "2026-12-10",
                "title": "Beach Walk",
                "mood": "happy",
                "place_name": "Anjuna",
                "tags": ["trip", "friends"],
                "notes": ["Best golden hour of the year."],
                "is_highlight": True,
            }
        ],
        "photos": [
            {
                "id": "p1",
                "memory_id": "m1",
                "caption": "Golden hour",
                "dominant_color": "#E27D60",
                "mime_type": "image/png",
                "base64_data": TINY_PNG_B64,
            }
        ],
    }


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["version"] == SERVICE_VERSION
    assert body["dependencies"]["weasyprint"] is True
    assert body["dependencies"]["in_memory_only"] is True
    assert body["limits"]["max_payload_bytes"] >= 1024


def test_sanitizer_strips_scripts_and_hydrates_photos():
    photo = CollectionPhotoPayload(
        id="p1",
        memory_id="m1",
        mime_type="image/png",
        base64_data=TINY_PNG_B64,
    )
    dirty = (
        '<html><body><script>alert(1)</script>'
        '<img src="photo://p1" onclick="evil()" />'
        '<img src="https://evil.example.com/track.png" /></body></html>'
    )
    cleaned = sanitize_and_hydrate_html(dirty, {"p1": photo})
    assert "<script" not in cleaned
    assert "onclick" not in cleaned
    assert "https://evil.example.com" not in cleaned
    assert f"data:image/png;base64,{TINY_PNG_B64}" in cleaned


def test_generate_scrapbook_returns_valid_pdf(monkeypatch):
    rate_limiter.clear()
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("SCRAPBOOK_API_TOKEN", raising=False)

    res = client.post("/v1/scrapbook/generate", json=_sample_payload())
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert res.content.startswith(b"%PDF-")
    assert len(res.content) > 1000


def test_oversized_payload_rejected_with_413(monkeypatch):
    rate_limiter.clear()
    monkeypatch.setenv("MAX_PAYLOAD_BYTES", "256")
    monkeypatch.delenv("SCRAPBOOK_API_TOKEN", raising=False)

    res = client.post("/v1/scrapbook/generate", json=_sample_payload())
    assert res.status_code == 413
    assert "limit" in res.json()["detail"].lower()


def test_rate_limiting_enforced_with_429(monkeypatch):
    rate_limiter.clear()
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("SCRAPBOOK_API_TOKEN", raising=False)
    monkeypatch.setenv("RATE_LIMIT_MAX_REQUESTS", "2")
    monkeypatch.setenv("RATE_LIMIT_WINDOW_SEC", "60")

    payload = _sample_payload()
    assert client.post("/v1/scrapbook/generate", json=payload).status_code == 200
    assert client.post("/v1/scrapbook/generate", json=payload).status_code == 200
    limited = client.post("/v1/scrapbook/generate", json=payload)
    assert limited.status_code == 429
    assert "Retry-After" in limited.headers
