import base64
from fastapi.testclient import TestClient

from app.main import app
from app.models import CollectionPhotoPayload
from app.pipeline.html_sanitizer import sanitize_and_hydrate_html

# Tiny valid 1x1 PNG base64
TINY_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW1sAAAAASUVORK5CYII="
)

client = TestClient(app)


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"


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
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("SCRAPBOOK_API_TOKEN", raising=False)

    payload = {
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

    res = client.post("/v1/scrapbook/generate", json=payload)
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert res.content.startswith(b"%PDF-")
    assert len(res.content) > 1000
