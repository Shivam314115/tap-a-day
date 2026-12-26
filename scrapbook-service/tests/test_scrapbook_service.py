import base64
import io
import re
import types as pytypes

from fastapi.testclient import TestClient
from PIL import Image

from app.main import SERVICE_VERSION, app, rate_limiter
from app.models import (
    CollectionMemoryPayload,
    CollectionPhotoPayload,
    GenerateScrapbookRequest,
)
from app.pipeline import art_director
from app.pipeline.html_sanitizer import sanitize_and_hydrate_html
from app.pipeline.image_utils import downscale_image_for_vision, infer_photo_orientation
from app.pipeline.magazine_composer import (
    compose_magazine_html,
    focal_point_to_object_position,
    get_readable_ink,
    pace_spreads,
)
from app.pipeline.pdf_renderer import LocalOnlyURLFetcher, render_html_to_pdf_bytes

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
    assert body["dependencies"]["relay_ephemeral"] is True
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


def _make_b64_image(width: int, height: int, color=(200, 90, 120), fmt="PNG") -> tuple[bytes, str]:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color).save(buf, format=fmt)
    raw = buf.getvalue()
    return raw, base64.b64encode(raw).decode("ascii")


def test_get_readable_ink_wcag_contrast():
    assert get_readable_ink("#FAF5EC") == "#1B1817"
    assert get_readable_ink("#F7EE99") == "#1B1817"
    assert get_readable_ink("#FFFFFF") == "#1B1817"
    assert get_readable_ink("#1B1817") == "#FFFDF7"
    assert get_readable_ink("#541434") == "#FFFDF7"
    assert get_readable_ink("#1E1924") == "#FFFDF7"
    assert get_readable_ink("#FFF") == "#1B1817"
    assert get_readable_ink("not-a-color") == "#1B1817"


def test_vinyl_tracks_uses_dynamic_readable_ink_for_ai_colors():
    req = GenerateScrapbookRequest(
        collection_id="col-contrast",
        collection_name="Neon Nights",
        memories=[CollectionMemoryPayload(id="m1", date="2026-11-01", notes=["Midnight synth."])],
        photos=[],
    )
    art = {
        "palette": {
            "cover_bg": "#111111",
            "accent": "#F7EE99",  # light accent -> dark ink
            "secondary": "#243B55",
            "pop_yellow": "#181822",  # dark pop_yellow -> cream ink
            "paper": "#FAF5EC",
            "ink": "#1B1817",
        },
        "cover": {"masthead_top": "NEON"},
        "spreads": [
            {
                "kind": "vinyl_tracks",
                "headline": "SIDE A",
                "story": "Late tracks.",
                "pull_quote": "Keep spinning.",
            }
        ],
    }
    html_out = compose_magazine_html(req, art)
    assert 'class="vinyl-tag-pill" style="background:#F7EE99;color:#1B1817;"' in html_out
    assert 'class="vinyl-notes-panel" style="background:#F7EE99;color:#1B1817;"' in html_out
    assert 'class="vinyl-title" style="color:#FFFDF7;"' in html_out
    assert "color: #541434" not in html_out


def test_focal_point_css_mapping():
    assert focal_point_to_object_position("top") == "50% 15%"
    assert focal_point_to_object_position("center") == "50% 50%"
    assert focal_point_to_object_position("bottom") == "50% 85%"
    assert focal_point_to_object_position("left") == "20% 50%"
    assert focal_point_to_object_position("right") == "80% 50%"
    assert focal_point_to_object_position(None) == "50% 50%"


def test_infer_orientation_from_metadata_and_pillow():
    _, land_b64 = _make_b64_image(400, 200)
    _, port_b64 = _make_b64_image(200, 400)
    _, sq_b64 = _make_b64_image(300, 300)

    assert infer_photo_orientation(
        CollectionPhotoPayload(id="a", memory_id="m1", orientation="portrait", base64_data=land_b64)
    ) == "portrait"
    assert infer_photo_orientation(
        CollectionPhotoPayload(id="b", memory_id="m1", width=1600, height=900, base64_data=TINY_PNG_B64)
    ) == "landscape"
    assert infer_photo_orientation(
        CollectionPhotoPayload(id="c", memory_id="m1", base64_data=land_b64)
    ) == "landscape"
    assert infer_photo_orientation(
        CollectionPhotoPayload(id="d", memory_id="m1", base64_data=port_b64)
    ) == "portrait"
    assert infer_photo_orientation(
        CollectionPhotoPayload(id="e", memory_id="m1", base64_data=sq_b64)
    ) == "square"


def test_downscale_image_for_vision_caps_longest_edge_at_512():
    raw, _ = _make_b64_image(1280, 720, color=(40, 140, 210), fmt="PNG")
    out_bytes, out_mime = downscale_image_for_vision(raw, "image/png", max_dim=512, quality=75)
    assert out_mime == "image/jpeg"
    with Image.open(io.BytesIO(out_bytes)) as img:
        assert max(img.size) == 512
        assert img.size == (512, 288)


def test_global_photo_dedup_hero_reservation_orientation_and_captions():
    _, land_b64 = _make_b64_image(400, 200)
    _, port_b64 = _make_b64_image(200, 400)

    photos = [
        CollectionPhotoPayload(id="hero", memory_id="m1", caption="Cover Sunset", width=200, height=400, base64_data=port_b64),
        CollectionPhotoPayload(id="p_port_1", memory_id="m1", caption="", width=200, height=400, base64_data=port_b64),
        CollectionPhotoPayload(id="p_port_2", memory_id="m2", caption="Walk", width=200, height=400, base64_data=port_b64),
        CollectionPhotoPayload(id="p_land_1", memory_id="m2", caption="", width=400, height=200, base64_data=land_b64),
        CollectionPhotoPayload(id="p_land_2", memory_id="m3", caption="Bayview", width=400, height=200, base64_data=land_b64),
    ]
    req = GenerateScrapbookRequest(
        collection_id="col-dedup",
        collection_name="Coastal Days",
        dominant_swatches=["#112233", "#F7EE99"],
        memories=[
            CollectionMemoryPayload(id="m1", date="2026-10-01", title="Day One", notes=["Warm ocean breeze."]),
            CollectionMemoryPayload(id="m2", date="2026-10-02", title="Day Two", notes=["Sunset cliffs."]),
            CollectionMemoryPayload(id="m3", date="2026-10-03", title="Day Three", notes=["Coffee on deck."]),
        ],
        photos=photos,
    )
    art = {
        "palette": {
            "cover_bg": "#112233",
            "accent": "#F7EE99",  # light accent -> must get dark #1B1817 ink
            "secondary": "#243B55",
            "pop_yellow": "#1B1817",  # dark bg -> must get light #FFFDF7 ink
            "paper": "#FAF5EC",
            "ink": "#1B1817",
        },
        "cover": {
            "masthead_top": "COASTAL DAYS",
            "hero_photo_id": "hero",
        },
        "focal_points": {"p_port_1": "top", "p_land_1": "right"},
        "photo_captions": {
            "p_port_1": "Generated vertical portrait note",
            "p_land_1": "Generated wide coastal horizon",
        },
        "spreads": [
            {
                "kind": "postcard_menu",  # prefers landscape slots
                "headline": "POSTCARDS",
                "story": "Two frames from the road.",
                "photo_ids": [],
            },
            {
                "kind": "striped_letter",  # prefers portrait slots
                "headline": "NOTES",
                "story": "Letters from the beach.",
                "photo_ids": ["hero", "p_port_1", "p_port_2"],  # hero must be filtered out (>=4 photos)
            },
        ],
    }

    html_out = compose_magazine_html(req, art)

    # Embedded @font-face rules for all four bundled typography families
    assert '@font-face { font-family: "Playfair Display"' in html_out
    assert '@font-face { font-family: "Lora"' in html_out
    assert '@font-face { font-family: "Indie Flower"' in html_out
    assert '@font-face { font-family: "Space Mono"' in html_out

    # Hero reserved exclusively on cover (1 occurrence), and no spread photo reused
    assert len(re.findall(r"photo://hero\b", html_out)) == 1
    assert len(re.findall(r"photo://p_land_1\b", html_out)) == 1
    assert len(re.findall(r"photo://p_land_2\b", html_out)) == 1
    assert len(re.findall(r"photo://p_port_1\b", html_out)) == 1
    assert len(re.findall(r"photo://p_port_2\b", html_out)) == 1

    # Postcards should have received landscape photos while striped_letter got portraits
    spread_parts = html_out.split('<section class="spread"')
    assert len(spread_parts) == 3  # cover split + 2 spreads
    assert "photo://p_land_1" in spread_parts[1]
    assert "photo://p_land_2" in spread_parts[1]
    assert "photo://p_port_1" in spread_parts[2]
    assert "photo://p_port_2" in spread_parts[2]

    # Focal-point CSS object-position and generated captions applied
    assert "object-position:50% 15%;" in html_out
    assert "object-position:80% 50%;" in html_out
    assert "Generated vertical portrait note" in html_out
    assert "Generated wide coastal horizon" in html_out


def test_gemini_vision_downscales_and_uses_updated_model_chain(monkeypatch):
    _, big_b64 = _make_b64_image(1200, 900, fmt="PNG")
    calls = []

    class FakeModels:
        def generate_content(self, model, contents, config):
            calls.append((model, contents))
            if model == "gemini-3.5-flash-lite":
                raise RuntimeError("transient overload")
            return pytypes.SimpleNamespace(
                text='{"palette":{"accent":"#E27D60"},"cover":{"masthead_top":"GOA","hero_photo_id":"p1"},"spreads":[{"kind":"editorial_collage","headline":"SUNSET","story":"Great walk.","pull_quote":"Golden hour.","photo_ids":["p1"]}]}'
            )

    class FakeClient:
        def __init__(self, api_key):
            self.models = FakeModels()

    fake_google = pytypes.SimpleNamespace(
        genai=pytypes.SimpleNamespace(
            Client=FakeClient,
            types=pytypes.SimpleNamespace(
                Part=pytypes.SimpleNamespace(
                    from_bytes=lambda data, mime_type: {"size": len(data), "mime": mime_type, "bytes": data}
                ),
                GenerateContentConfig=lambda **kw: kw,
            ),
        )
    )
    import sys

    monkeypatch.setitem(sys.modules, "google", fake_google)
    monkeypatch.setitem(sys.modules, "google.genai", fake_google.genai)
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

    req = GenerateScrapbookRequest(
        collection_id="col-vis",
        collection_name="Goa",
        dominant_swatches=["#E27D60", "#5B8FB9"],
        memories=[CollectionMemoryPayload(id="m1", date="2026-12-10", notes=["Sunny day."])],
        photos=[CollectionPhotoPayload(id="p1", memory_id="m1", mime_type="image/png", base64_data=big_b64)],
    )
    html_out, mode = art_director.generate_bespoke_magazine_html(req)
    assert mode == "frontier:gemini-3.8-flash"
    assert [m for m, _ in calls] == ["gemini-3.5-flash-lite", "gemini-3.8-flash"]
    assert "#E27D60, #5B8FB9" in calls[0][1][0]
    vision_part = calls[0][1][1]
    assert vision_part["mime"] == "image/jpeg"
    with Image.open(io.BytesIO(vision_part["bytes"])) as img:
        assert max(img.size) == 512
    assert f"data:image/png;base64,{big_b64}" in html_out


def test_quiet_feature_pacing_breaks_up_busy_spreads():
    _, sq_b64 = _make_b64_image(300, 300)
    req = GenerateScrapbookRequest(
        collection_id="col-pace",
        collection_name="Pacing Test",
        memories=[
            CollectionMemoryPayload(id="m1", date="2026-09-01", notes=["Morning light."]),
            CollectionMemoryPayload(id="m2", date="2026-09-02", notes=["Noon rush."]),
        ],
        photos=[
            CollectionPhotoPayload(id=f"p{i}", memory_id="m1", base64_data=sq_b64)
            for i in range(6)
        ],
    )
    busy_only = [
        {"kind": "editorial_collage", "headline": "ONE", "story": "Busy 1.", "photo_ids": ["p1", "p2"]},
        {"kind": "daily_pixel", "headline": "TWO", "story": "Busy 2.", "pull_quote": "Quiet pause.", "photo_ids": ["p3", "p4"]},
        {"kind": "film_contact_sheet", "headline": "THREE", "story": "Busy 3.", "pull_quote": "Closing frame.", "photo_ids": ["p5"]},
    ]
    paced = pace_spreads(busy_only, req)
    kinds = [sp["kind"] for sp in paced]
    assert kinds == [
        "editorial_collage",
        "quiet_feature",
        "daily_pixel",
        "quiet_feature",
        "film_contact_sheet",
    ]
    html_out = compose_magazine_html(req, {"spreads": busy_only})
    assert "quiet-pull-quote" in html_out
    assert "quiet-photo-card" in html_out


def test_paged_media_folios_colophon_and_print_bleed():
    _, sq_b64 = _make_b64_image(300, 300)
    base_kwargs = dict(
        collection_id="col-folio",
        collection_name='Autumn "Edition"',
        edition_subtitle="October Field Notes",
        memories=[
            CollectionMemoryPayload(id="m1", date="2026-10-01", notes=["Arrived."]),
            CollectionMemoryPayload(id="m2", date="2026-10-14", notes=["Departed."]),
        ],
        photos=[CollectionPhotoPayload(id="p1", memory_id="m1", mime_type="image/png", base64_data=sq_b64)],
    )
    art = {
        "spreads": [
            {"kind": "editorial_collage", "headline": "LEAF FALL", "story": "Crisp air.", "photo_ids": ["p1"]}
        ]
    }

    html_no_bleed = compose_magazine_html(GenerateScrapbookRequest(print_bleed=False, **base_kwargs), art)
    assert "@page :first" in html_no_bleed
    assert "@page :left" in html_no_bleed
    assert "@page :right" in html_no_bleed
    assert "counter(page)" in html_no_bleed
    assert "2026-10-01 – 2026-10-14" in html_no_bleed
    assert "bleed: 3mm; marks: crop;" not in html_no_bleed
    assert 'class="colophon"' in html_no_bleed
    assert "Made with Tap a Day" in html_no_bleed
    assert '<span class="colophon-val">2</span>' in html_no_bleed
    assert '<span class="colophon-val">1</span>' in html_no_bleed

    html_bleed = compose_magazine_html(GenerateScrapbookRequest(print_bleed=True, **base_kwargs), art)
    assert "bleed: 3mm; marks: crop;" in html_bleed


def test_paper_grain_washi_svg_and_sanitizer_safety():
    _, sq_b64 = _make_b64_image(300, 300)
    req = GenerateScrapbookRequest(
        collection_id="col-svg",
        collection_name="SVG Craft",
        memories=[CollectionMemoryPayload(id="m1", date="2026-08-08", notes=["Paper grain test."])],
        photos=[
            CollectionPhotoPayload(id=f"p{i}", memory_id="m1", mime_type="image/png", base64_data=sq_b64)
            for i in range(4)
        ],
    )
    art = {
        "spreads": [
            {"kind": "editorial_collage", "headline": "ARCHIVE", "story": "Craft details.", "photo_ids": ["p1", "p2", "p3"]}
        ]
    }
    raw_html = compose_magazine_html(req, art)
    assert "<feTurbulence" in raw_html
    assert "opacity:0.04;" in raw_html
    assert 'class="washi-tape-svg"' in raw_html

    rotations = [float(m) for m in re.findall(r'class="ed-polaroid" style="transform:rotate\((-?\d+(?:\.\d+)?)deg\);border:1px solid', raw_html)]
    assert len(rotations) >= 1
    assert all(-1.8 <= r <= 1.8 for r in rotations)

    # Inject unsafe constructs alongside trusted SVG primitives and verify sanitizer behavior
    dirty = (
        raw_html
        + '<foreignObject><div onload="alert(1)">bad</div></foreignObject>'
        + '<a xlink:href="javascript:alert(1)">bad</a>'
    )
    cleaned = sanitize_and_hydrate_html(dirty, {p.id: p for p in req.photos})
    assert "<foreignObject" not in cleaned
    assert "javascript:alert" not in cleaned
    assert "<feTurbulence" in cleaned
    assert 'class="washi-tape-svg"' in cleaned
    assert 'filter="url(#grain_' in cleaned

    # Verify LocalOnlyURLFetcher rejects external URLs and local filesystem paths
    fetcher = LocalOnlyURLFetcher()
    for blocked in ("https://example.com/font.ttf", "http://127.0.0.1:8000", "file:///etc/passwd"):
        try:
            fetcher.fetch(blocked)
            raise AssertionError(f"Expected ValueError for {blocked}")
        except ValueError:
            pass


def test_weasyprint_renders_exact_page_count_with_bleed_and_all_spread_kinds():
    from weasyprint import HTML

    _, port_b64 = _make_b64_image(200, 320, fmt="PNG")
    _, land_b64 = _make_b64_image(320, 200, fmt="PNG")
    photos = [
        CollectionPhotoPayload(id="h1", memory_id="m1", width=200, height=320, mime_type="image/png", base64_data=port_b64),
        CollectionPhotoPayload(id="p1", memory_id="m1", width=200, height=320, mime_type="image/png", base64_data=port_b64),
        CollectionPhotoPayload(id="p2", memory_id="m2", width=320, height=200, mime_type="image/png", base64_data=land_b64),
        CollectionPhotoPayload(id="p3", memory_id="m2", width=200, height=320, mime_type="image/png", base64_data=port_b64),
        CollectionPhotoPayload(id="p4", memory_id="m3", width=320, height=200, mime_type="image/png", base64_data=land_b64),
    ]
    req = GenerateScrapbookRequest(
        collection_id="col-full-render",
        collection_name="Print Ready Issue",
        print_bleed=True,
        memories=[
            CollectionMemoryPayload(id="m1", date="2026-05-01", title="Day 1", notes=["First note."]),
            CollectionMemoryPayload(id="m2", date="2026-05-02", title="Day 2", notes=["Second note."]),
            CollectionMemoryPayload(id="m3", date="2026-05-03", title="Day 3", notes=["Third note."]),
        ],
        photos=photos,
    )
    art = {
        "cover": {"masthead_top": "PRINT ISSUE", "hero_photo_id": "h1"},
        "spreads": [
            {"kind": "editorial_collage", "headline": "PART ONE", "story": "Story one.", "photo_ids": ["p1", "p2"]},
            {"kind": "quiet_feature", "headline": "BREATHER", "pull_quote": "Stillness matters.", "photo_ids": ["p3"]},
            {"kind": "daily_pixel", "headline": "PIXEL", "story": "Story two.", "photo_ids": ["p4"]},
        ],
    }
    hydrated = sanitize_and_hydrate_html(
        compose_magazine_html(req, art),
        {p.id: p for p in photos},
    )
    doc = HTML(string=hydrated, url_fetcher=LocalOnlyURLFetcher()).render()
    # Expected pages: 1 Cover + 3 Spreads + 1 Colophon = 5 exact pages (no overflow spills)
    assert len(doc.pages) == 5
    pdf_bytes = render_html_to_pdf_bytes(hydrated)
    assert pdf_bytes.startswith(b"%PDF-")
    assert len(pdf_bytes) > 5000


def test_two_step_plan_and_render_endpoints(monkeypatch):
    rate_limiter.clear()
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("SCRAPBOOK_API_TOKEN", raising=False)

    payload = _sample_payload()
    payload["dominant_swatches"] = ["#E27D60", "#2A3D45"]

    plan_res = client.post("/v1/scrapbook/plan", json=payload)
    assert plan_res.status_code == 200
    body = plan_res.json()
    assert body["engine"] == "deterministic"
    art_dir = body["art_direction"]
    assert "cover" in art_dir and "spreads" in art_dir
    assert len(art_dir["spreads"]) >= 1

    # Mutate cover headline and pull quote as user edits in the Review modal
    art_dir["cover"]["masthead_top"] = "EDITED COVER"
    art_dir["spreads"][0]["pull_quote"] = "Edited user pull quote."

    # Verify /render never calls Gemini / plan_bespoke_art_direction again
    def _must_not_call_plan(_req):
        raise AssertionError("/render must not invoke Stage 1 planning")

    monkeypatch.setattr(art_director, "plan_bespoke_art_direction", _must_not_call_plan)

    render_payload = {**payload, "print_bleed": True, "art_direction": art_dir}
    render_res = client.post("/v1/scrapbook/render", json=render_payload)
    assert render_res.status_code == 200
    assert render_res.headers["content-type"] == "application/pdf"
    assert render_res.headers.get("x-scrapbook-engine") == "edited-draft"
    assert render_res.content.startswith(b"%PDF-")
    assert len(render_res.content) > 1000
