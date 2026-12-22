import base64
import json
import logging
import os
from typing import Any, Dict, List

from app.models import GenerateScrapbookRequest, RenderScrapbookRequest
from app.pipeline.html_sanitizer import sanitize_and_hydrate_html
from app.pipeline.image_utils import downscale_image_for_vision, infer_photo_orientation
from app.pipeline.magazine_composer import compose_magazine_html

logger = logging.getLogger("scrapbook.art_director")


class FrontierGenerationError(RuntimeError):
    """Raised when GEMINI_API_KEY is configured but the frontier AI call fails."""


def build_deterministic_art_direction(req: GenerateScrapbookRequest) -> Dict[str, Any]:
    """
    Deterministic bespoke Art Direction JSON used ONLY when GEMINI_API_KEY is unset.
    """
    palette_colors = [c for c in req.dominant_swatches if c] or [
        p.dominant_color for p in req.photos if p.dominant_color
    ]
    accent = palette_colors[0] if palette_colors else "#E64980"
    secondary = palette_colors[1] if len(palette_colors) > 1 else "#5B8FB9"

    sorted_memories = sorted(req.memories, key=lambda m: m.date)
    memories_by_id = {m.id: m for m in sorted_memories}
    all_notes = [n for m in sorted_memories for n in m.notes if n.strip()]
    top_quote = all_notes[0] if all_notes else (req.edition_subtitle or req.collection_name)

    focal_points: Dict[str, str] = {}
    photo_captions: Dict[str, str] = {}
    for p in req.photos:
        ori = infer_photo_orientation(p)
        focal_points[p.id] = p.focal_point or ("top" if ori == "portrait" else "center")
        if not (p.caption or "").strip():
            mem = memories_by_id.get(p.memory_id)
            if mem is not None:
                photo_captions[p.id] = (
                    (mem.notes[0][:72] if mem.notes else None)
                    or mem.title
                    or mem.place_name
                    or mem.date
                )
            else:
                photo_captions[p.id] = req.collection_name

    spread_kinds = ["editorial_collage", "quiet_feature", "daily_pixel", "striped_letter"]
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
        "focal_points": focal_points,
        "photo_captions": photo_captions,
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


def plan_bespoke_art_direction(req: GenerateScrapbookRequest) -> tuple[Dict[str, Any], str]:
    """
    Stage 1: Gemini (or deterministic fallback when GEMINI_API_KEY is unset) inspects
    the user's photos, notes, moods, tags, swatches, and style hint and returns
    editable editorial Art Direction JSON plus the engine identifier.
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model_name = (
        os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        or "gemini-3.5-flash-lite"
    )

    if not api_key:
        return build_deterministic_art_direction(req), "deterministic"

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
        f"- Photo id={p.id!r} (memory={p.memory_id}, orientation={infer_photo_orientation(p)}): "
        f"caption={p.caption!r}, dominant_color={p.dominant_color!r}"
        for p in req.photos
    ]
    swatches_line = (
        ", ".join(req.dominant_swatches[:5])
        if req.dominant_swatches
        else "derive from attached photo dominant colors"
    )

    prompt = (
        "You are an award-winning indie print magazine Art Director designing a bespoke, personal "
        "scrapbook magazine for a Tap a Day user.\n"
        f"Collection: {req.collection_name}\n"
        f"Subtitle: {req.edition_subtitle or 'Personal Collection Issue'}\n"
        f"Style Hint: {req.style_hint or 'Choose a vibrant mix matching the collection photos and mood'}\n"
        f"Dominant Swatches (harmonize the palette around these hex colors): {swatches_line}\n\n"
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
        '  "focal_points": {\n'
        '    "<photo_id>": "one of: top | center | bottom | left | right"\n'
        "  },\n"
        '  "photo_captions": {\n'
        '    "<photo_id_with_empty_caption>": "Concise grounded 1-line caption (4-10 words)"\n'
        "  },\n"
        '  "spreads": [\n'
        "    {\n"
        '      "kind": "one of: editorial_collage | quiet_feature | daily_pixel | vinyl_tracks | striped_letter | milestone_timeline | postcard_menu | film_contact_sheet",\n'
        '      "kicker": "CHAPTER 01 · DATE",\n'
        '      "headline": "Expressive spread headline (3-6 words)",\n'
        '      "story": "Warm, specific 2-4 sentence editorial story quoting/synthesizing ONLY the real memories in this spread (no invented events)",\n'
        '      "pull_quote": "Best 1-line quote or takeaway from the user notes",\n'
        '      "photo_ids": ["exact photo ids assigned to this spread (prefer unused photos and match frame orientations)"],\n'
        '      "palette_swatches": ["#hex1", "#hex2", "#hex3", "#hex4", "#hex5", "#hex6"],\n'
        '      "list_items": [{"title": "Moment / song / highlight (3-5 words)", "meta": "Place or mood or date"}]\n'
        "    }\n"
        "  ]\n"
        "}\n\n"
        "ART DIRECTION RULES:\n"
        "- Harmonize `palette` and `palette_swatches` with Dominant Swatches when provided.\n"
        "- Tailor colors and spread kinds (`editorial_collage`, `quiet_feature`, `daily_pixel`, `vinyl_tracks`, `striped_letter`, `milestone_timeline`, `postcard_menu`, `film_contact_sheet`) to the collection mood & style hint, using a varied mix of 3 to 5 spreads. Alternate dense collage/contact-sheet spreads with calm breather spreads (`quiet_feature`, `striped_letter`, `postcard_menu`).\n"
        "- Quote and synthesize ONLY real facts, places, moods, captions, and notes from MEMORIES/PHOTOS.\n"
        "- Pick `hero_photo_id` from the most striking attached photo (do not repeat it in spreads when 4+ photos exist).\n"
        "- For each attached photo, choose `focal_point` (`top` when heads/faces are in upper frame, otherwise `center`/`bottom`/`left`/`right`).\n"
        "- Provide a grounded 1-line `photo_captions` entry (`generated_caption`) for every photo whose user `caption` is empty."
    )

    contents: list = [prompt]
    for p in req.photos[:12]:
        try:
            raw_bytes = base64.b64decode(p.base64_data)
            vision_bytes, vision_mime = downscale_image_for_vision(
                raw_bytes, p.mime_type, max_dim=512, quality=75
            )
            contents.append(types.Part.from_bytes(data=vision_bytes, mime_type=vision_mime))
        except Exception:
            continue

    candidate_models: List[str] = []
    for m in [
        model_name,
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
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

    return art, f"frontier:{used_model}"


def render_bespoke_magazine_html(
    req: GenerateScrapbookRequest | RenderScrapbookRequest,
    art: Dict[str, Any],
) -> str:
    """
    Stages 2 & 3: Compose editorial spreads from (optionally user-edited) Art Direction JSON
    and hydrate photo URIs safely inside in-memory sanitized HTML.
    """
    photos_by_id = {p.id: p for p in req.photos}
    raw_html = compose_magazine_html(req, art)  # type: ignore[arg-type]
    return sanitize_and_hydrate_html(raw_html, photos_by_id)


def generate_bespoke_magazine_html(req: GenerateScrapbookRequest) -> tuple[str, str]:
    """
    One-step convenience pipeline combining Stage 1 (Art Director) and Stages 2–3 (Compose/Render).
    """
    art, engine = plan_bespoke_art_direction(req)
    return render_bespoke_magazine_html(req, art), engine
