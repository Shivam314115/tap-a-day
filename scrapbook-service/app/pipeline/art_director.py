import base64
import json
import logging
import os
from typing import Any, Dict, List

from app.models import GenerateScrapbookRequest
from app.pipeline.html_sanitizer import sanitize_and_hydrate_html
from app.pipeline.magazine_composer import compose_magazine_html

logger = logging.getLogger("scrapbook.art_director")


class FrontierGenerationError(RuntimeError):
    """Raised when GEMINI_API_KEY is configured but the frontier AI call fails."""


def build_deterministic_art_direction(req: GenerateScrapbookRequest) -> Dict[str, Any]:
    """
    Deterministic bespoke Art Direction JSON used ONLY when GEMINI_API_KEY is unset.
    """
    palette_colors = [p.dominant_color for p in req.photos if p.dominant_color]
    accent = palette_colors[0] if palette_colors else "#E64980"
    secondary = palette_colors[1] if len(palette_colors) > 1 else "#5B8FB9"

    sorted_memories = sorted(req.memories, key=lambda m: m.date)
    all_notes = [n for m in sorted_memories for n in m.notes if n.strip()]
    top_quote = all_notes[0] if all_notes else (req.edition_subtitle or req.collection_name)

    spread_kinds = ["editorial_collage", "daily_pixel", "vinyl_tracks", "striped_letter"]
    spreads: List[Dict[str, Any]] = []

    chunk_size = max(1, (len(sorted_memories) + 2) // 3)
    for i in range(0, min(len(sorted_memories), 9), chunk_size):
        chunk = sorted_memories[i : i + chunk_size]
        mem_ids = {m.id for m in chunk}
        chunk_photos = [p.id for p in req.photos if p.memory_id in mem_ids]
        notes = [n for m in chunk for n in m.notes if n.strip()]
        titles = [m.title or m.date for m in chunk]
        spread_idx = len(spreads)
        spreads.append(
            {
                "kind": spread_kinds[spread_idx % len(spread_kinds)],
                "kicker": f"CHAPTER 0{spread_idx + 1} · {chunk[0].date}",
                "headline": (chunk[0].title or req.collection_name).upper(),
                "story": " ".join(notes[:3]) or f"Remembered from {chunk[0].date}.",
                "pull_quote": notes[0] if notes else top_quote,
                "photo_ids": chunk_photos,
                "list_items": [
                    {"title": t, "meta": chunk[j].place_name or chunk[j].mood or chunk[j].date}
                    for j, t in enumerate(titles[:5])
                ],
            }
        )

    if not spreads:
        spreads.append(
            {
                "kind": "editorial_collage",
                "kicker": "CHAPTER 01",
                "headline": req.collection_name.upper(),
                "story": top_quote,
                "pull_quote": top_quote,
                "photo_ids": [p.id for p in req.photos],
                "list_items": [],
            }
        )

    return {
        "palette": {
            "cover_bg": "#1D1824",
            "accent": accent,
            "secondary": secondary,
            "pop_yellow": "#F7EE99",
            "paper": "#FAF5EC",
            "ink": "#1B1817",
        },
        "cover": {
            "masthead_top": req.collection_name.upper(),
            "masthead_sub": "MAGAZINE",
            "edition_stamp": (req.edition_subtitle or "COLLECTOR'S ISSUE").upper(),
            "year_badge": sorted_memories[0].date[:4] if sorted_memories else "2026",
            "hero_photo_id": req.photos[0].id if req.photos else "",
            "callouts": [
                {"label": "MEMORIES", "text": f"{len(sorted_memories)} CHAPTERS"},
                {"label": "FRAMES", "text": f"{len(req.photos)} PHOTOS"},
                {"label": "HIGHLIGHT", "text": (sorted_memories[0].title or sorted_memories[0].date)[:26]},
                {"label": "ARCHIVE", "text": "TAP A DAY"},
            ],
        },
        "spreads": spreads,
    }


def _parse_json_response(raw_text: str) -> Dict[str, Any]:
    text = raw_text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return json.loads(text)


def generate_bespoke_magazine_html(req: GenerateScrapbookRequest) -> tuple[str, str]:
    """
    Two-stage bespoke magazine pipeline:
    1. Gemini inspects the user's photos, notes, moods, tags, and style hint and
       returns bespoke editorial Art Direction JSON.
    2. `compose_magazine_html` renders the Art Direction JSON into full-bleed,
       print-ready open magazine spreads with zero CSS glitches.
    """
    photos_by_id = {p.id: p for p in req.photos}
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model_name = (
        os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        or "gemini-3.5-flash-lite"
    )

    if not api_key:
        art = build_deterministic_art_direction(req)
        raw_html = compose_magazine_html(req, art)
        return sanitize_and_hydrate_html(raw_html, photos_by_id), "deterministic"

    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)

    memory_lines = []
    for m in req.memories:
        memory_lines.append(
            f"- Memory {m.id} ({m.date}): title={m.title!r}, mood={m.mood!r}, "
            f"place={m.place_name!r}, tags={m.tags}, notes={m.notes}"
        )
    photo_lines = [
        f"- Photo id={p.id!r} (memory={p.memory_id}): caption={p.caption!r}, dominant_color={p.dominant_color!r}"
        for p in req.photos
    ]

    prompt = (
        "You are an award-winning indie print magazine Art Director designing a bespoke, personal "
        "scrapbook magazine for a Tap a Day user.\n"
        f"Collection: {req.collection_name}\n"
        f"Subtitle: {req.edition_subtitle or 'Personal Collection Issue'}\n"
        f"Style Hint: {req.style_hint or 'Choose a vibrant mix matching the collection photos and mood'}\n\n"
        "MEMORIES:\n" + "\n".join(memory_lines) + "\n\n"
        "PHOTOS:\n" + ("\n".join(photo_lines) if photo_lines else "(no photos)") + "\n\n"
        "Return ONLY valid JSON matching this exact schema:\n"
        "{\n"
        '  "palette": {\n'
        '    "cover_bg": "#1E1924",\n'
        '    "accent": "#E64980",\n'
        '    "secondary": "#5B8FB9",\n'
        '    "pop_yellow": "#F7EE99",\n'
        '    "paper": "#FAF5EC",\n'
        '    "ink": "#1B1817"\n'
        "  },\n"
        '  "cover": {\n'
        '    "masthead_top": "SHORT BOLD COVER TITLE (2-3 words max)",\n'
        '    "masthead_sub": "MAGAZINE or EDITION",\n'
        '    "edition_stamp": "E.G. DECEMBER 2026 EDITION",\n'
        '    "year_badge": "2026",\n'
        '    "hero_photo_id": "<exact photo id from PHOTOS or empty string>",\n'
        '    "callouts": [{"label": "FEATURE", "text": "Short 2-4 word hook"}, ... 4 total]\n'
        "  },\n"
        '  "spreads": [\n'
        "    {\n"
        '      "kind": "one of: editorial_collage | daily_pixel | vinyl_tracks | striped_letter | milestone_timeline | postcard_menu | film_contact_sheet",\n'
        '      "kicker": "CHAPTER 01 · DATE",\n'
        '      "headline": "Expressive spread headline (3-6 words)",\n'
        '      "story": "Warm, specific 2-4 sentence editorial story quoting/synthesizing ONLY the real memories in this spread (no invented events)",\n'
        '      "pull_quote": "Best 1-line quote or takeaway from the user notes",\n'
        '      "photo_ids": ["exact photo ids assigned to this spread"],\n'
        '      "palette_swatches": ["#hex1", "#hex2", "#hex3", "#hex4", "#hex5", "#hex6"],\n'
        '      "list_items": [{"title": "Moment / song / highlight (3-5 words)", "meta": "Place or mood or date"}]\n'
        "    }\n"
        "  ]\n"
        "}\n\n"
        "ART DIRECTION RULES:\n"
        "- Tailor colors and spread kinds (`editorial_collage`, `daily_pixel`, `vinyl_tracks`, `striped_letter`, `milestone_timeline`, `postcard_menu`, `film_contact_sheet`) to the collection mood & style hint, using a varied mix of 3 to 5 spreads so no two pages look the same.\n"
        "- Quote and synthesize ONLY real facts, places, moods, captions, and notes from MEMORIES/PHOTOS.\n"
        "- Pick `hero_photo_id` from the most striking attached photo."
    )

    contents: list = [prompt]
    for p in req.photos[:12]:
        try:
            raw_bytes = base64.b64decode(p.base64_data)
            contents.append(types.Part.from_bytes(data=raw_bytes, mime_type=p.mime_type))
        except Exception:
            continue

    candidate_models: List[str] = []
    for m in [
        model_name,
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.6-flash",
        "gemini-3.7-flash",
    ]:
        if m and m not in candidate_models:
            candidate_models.append(m)

    art: Dict[str, Any] | None = None
    used_model = model_name
    last_exc: Exception | None = None
    for cand in candidate_models:
        try:
            response = client.models.generate_content(
                model=cand,
                contents=contents,
                config=types.GenerateContentConfig(
                    temperature=0.85,
                    max_output_tokens=6144,
                    response_mime_type="application/json",
                ),
            )
            parsed = _parse_json_response(response.text or "")
            if not isinstance(parsed, dict) or not parsed.get("spreads"):
                raise ValueError("Missing spreads array in Gemini JSON")
            art = parsed
            used_model = cand
            break
        except Exception as exc:
            last_exc = exc
            logger.warning("Gemini model=%s attempt failed: %s", cand, exc)
            continue

    if art is None:
        raise FrontierGenerationError(
            f"All Gemini models failed (last: {last_exc})"
        ) from last_exc

    raw_html = compose_magazine_html(req, art)
    hydrated = sanitize_and_hydrate_html(raw_html, photos_by_id)
    return hydrated, f"frontier:{used_model}"
