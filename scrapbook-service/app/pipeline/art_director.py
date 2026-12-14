import base64
import html
import logging
import os
import re
from typing import Dict, List

from app.models import CollectionPhotoPayload, GenerateScrapbookRequest
from app.pipeline.html_sanitizer import sanitize_and_hydrate_html

logger = logging.getLogger("scrapbook.art_director")


def _extract_html_from_response(raw_text: str) -> str:
    fenced = re.search(r"```html\s*(.*?)\s*```", raw_text, re.DOTALL | re.IGNORECASE)
    if fenced:
        return fenced.group(1).strip()
    generic = re.search(r"```\s*(.*?)\s*```", raw_text, re.DOTALL)
    if generic:
        return generic.group(1).strip()
    return raw_text.strip()


def build_deterministic_magazine_html(req: GenerateScrapbookRequest) -> str:
    """
    Deterministic multi-page editorial magazine fallback used ONLY when
    GEMINI_API_KEY is unset (e.g. local offline tests).
    """
    photos_by_mem: Dict[str, List[CollectionPhotoPayload]] = {}
    for p in req.photos:
        photos_by_mem.setdefault(p.memory_id, []).append(p)

    palette_colors = [p.dominant_color for p in req.photos if p.dominant_color]
    accent = palette_colors[0] if palette_colors else "#C85A7C"
    secondary = palette_colors[1] if len(palette_colors) > 1 else "#2B3A55"

    cover_photo = req.photos[0] if req.photos else None
    cover_img_tag = (
        f'<img class="cover-hero" src="photo://{html.escape(cover_photo.id)}" alt="Cover" />'
        if cover_photo
        else '<div class="cover-placeholder"></div>'
    )

    sorted_memories = sorted(req.memories, key=lambda m: m.date)
    date_range = (
        f"{sorted_memories[0].date} — {sorted_memories[-1].date}"
        if len(sorted_memories) > 1
        else sorted_memories[0].date
    )

    pages_html: List[str] = [
        f"""
        <section class="page cover-page">
          <div class="cover-badge">SPECIAL EDITION · {html.escape(date_range)}</div>
          <h1 class="cover-title">{html.escape(req.collection_name.upper())}</h1>
          <p class="cover-sub">{html.escape(req.edition_subtitle or "Curated from your Tap a Day collection")}</p>
          <div class="cover-frame">{cover_img_tag}</div>
          <div class="cover-footer">
            <span>{len(sorted_memories)} MEMORIES</span>
            <span>{len(req.photos)} FRAMES</span>
          </div>
        </section>
        """
    ]

    for idx, mem in enumerate(sorted_memories):
        mem_photos = photos_by_mem.get(mem.id, [])
        notes_html = "".join(
            f'<p class="story-para">{html.escape(n)}</p>' for n in mem.notes if n.strip()
        )
        tags_html = "".join(
            f'<span class="tag-chip">#{html.escape(t)}</span>' for t in mem.tags[:6]
        )
        photos_html = "".join(
            f"""
            <figure class="polaroid" style="transform: rotate({(-2 if i % 2 == 0 else 2)}deg);">
              <img src="photo://{html.escape(p.id)}" alt="{html.escape(p.caption or 'Memory')}" />
              <figcaption>{html.escape(p.caption or mem.date)}</figcaption>
            </figure>
            """
            for i, p in enumerate(mem_photos[:4])
        )
        meta_bits = [bit for bit in [mem.mood, mem.place_name] if bit]
        meta_line = " · ".join(meta_bits) if meta_bits else "Personal archive"

        pages_html.append(
            f"""
            <section class="page spread-page">
              <div class="spread-header">
                <span class="issue-num">PAGE {idx + 2:02d}</span>
                <span class="spread-date">{html.escape(mem.date)}</span>
              </div>
              <h2 class="spread-title">{html.escape(mem.title or mem.date)}</h2>
              <div class="spread-meta">{html.escape(meta_line)}</div>
              <div class="tags-row">{tags_html}</div>
              <div class="story-box">{notes_html or '<p class="story-para">Captured moment.</p>'}</div>
              <div class="photo-grid">{photos_html}</div>
            </section>
            """
        )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  @page {{ size: A5; margin: 0; }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; padding: 0; font-family: Georgia, serif; color: #1E1A18; background: #FAF6F0; }}
  .page {{ width: 148mm; height: 210mm; padding: 14mm; page-break-after: always; position: relative; overflow: hidden; background: #FAF6F0; }}
  .cover-page {{ background: {secondary}; color: #FAF6F0; display: flex; flex-direction: column; justify-content: space-between; }}
  .cover-badge {{ font-family: sans-serif; font-size: 8.5pt; letter-spacing: 1.8px; border-bottom: 1px solid rgba(250,246,240,0.35); padding-bottom: 4mm; }}
  .cover-title {{ font-size: 26pt; line-height: 1.05; margin: 5mm 0 2mm 0; }}
  .cover-sub {{ font-family: sans-serif; font-size: 10pt; opacity: 0.88; margin: 0 0 6mm 0; }}
  .cover-frame {{ width: 100%; height: 108mm; border: 2px solid {accent}; padding: 3mm; overflow: hidden; }}
  .cover-hero {{ width: 100%; height: 100%; object-fit: cover; }}
  .cover-placeholder {{ width: 100%; height: 100%; background: {accent}; opacity: 0.35; }}
  .cover-footer {{ display: flex; justify-content: space-between; font-family: sans-serif; font-size: 8.5pt; letter-spacing: 1.4px; padding-top: 4mm; border-top: 1px solid rgba(250,246,240,0.35); }}
  .spread-header {{ display: flex; justify-content: space-between; font-family: sans-serif; font-size: 8pt; color: {accent}; border-bottom: 1px solid #DDD4C8; padding-bottom: 2.5mm; margin-bottom: 4mm; }}
  .spread-title {{ font-size: 17pt; margin: 0 0 1.5mm 0; color: {secondary}; }}
  .spread-meta {{ font-family: sans-serif; font-size: 8.5pt; color: #6E6259; margin-bottom: 3mm; }}
  .tags-row {{ margin-bottom: 4mm; }}
  .tag-chip {{ display: inline-block; font-family: sans-serif; font-size: 7.5pt; padding: 1mm 2.5mm; margin-right: 1.5mm; border-radius: 3mm; background: #EFE7DC; color: {secondary}; }}
  .story-box {{ border-left: 2.5px solid {accent}; padding-left: 3.5mm; margin-bottom: 5mm; }}
  .story-para {{ font-size: 9.5pt; line-height: 1.45; margin: 0 0 2mm 0; }}
  .photo-grid {{ display: flex; flex-wrap: wrap; gap: 4mm; }}
  .polaroid {{ width: 56mm; margin: 0; padding: 2.5mm 2.5mm 4mm 2.5mm; background: #FFFFFF; border: 1px solid #DFD6CA; }}
  .polaroid img {{ width: 100%; height: 44mm; object-fit: cover; display: block; }}
  .polaroid figcaption {{ font-family: sans-serif; font-size: 7.5pt; color: #4D443D; margin-top: 2mm; text-align: center; }}
</style>
</head>
<body>{''.join(pages_html)}</body>
</html>"""


class FrontierGenerationError(RuntimeError):
    """Raised when GEMINI_API_KEY is configured but the frontier AI call fails."""


def generate_bespoke_magazine_html(req: GenerateScrapbookRequest) -> tuple[str, str]:
    """
    Uses Gemini 3.8 Flash (when GEMINI_API_KEY is present) to design a bespoke,
    magazine-grade open-spread scrapbook tailored uniquely to the user's
    collection photos, story, palette, and style hint.
    """
    photos_by_id = {p.id: p for p in req.photos}
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model_name = (
        os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        or "gemini-3.5-flash-lite"
    )

    if not api_key:
        fallback_html = build_deterministic_magazine_html(req)
        return sanitize_and_hydrate_html(fallback_html, photos_by_id), "deterministic"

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
        f"- Photo id={p.id} (memory={p.memory_id}): caption={p.caption!r}, dominant_color={p.dominant_color!r}"
        for p in req.photos
    ]

    prompt = (
        "You are an elite indie magazine art director & bespoke scrapbook designer (inspired by layered print magazines: "
        "full-bleed Vogue/editorial covers with bold overlay mastheads, retro MS-Paint window photo grids, "
        "colorful pop vinyl record tracklists, striped coastal typewriter letters, and collage pull-quotes).\n\n"
        "TASK: Design a ONE-OF-A-KIND multi-page bespoke print magazine PDF tailored ONLY to this specific collection "
        "(never a repetitive plain document or fixed cookie-cutter grid):\n"
        f"- Collection Name: {req.collection_name}\n"
        f"- Edition Subtitle: {req.edition_subtitle or 'Personal Collection Issue'}\n"
        f"- Style Hint from User: {req.style_hint or 'Surprise me with an iconic editorial aesthetic matching the photos and mood'}\n\n"
        "MEMORIES IN THIS COLLECTION:\n" + "\n".join(memory_lines) + "\n\n"
        "PHOTOS ATTACHED:\n" + ("\n".join(photo_lines) if photo_lines else "(no photos)") + "\n\n"
        "LAYOUT & VISUAL DESIGN RULES (CRITICAL — rendered by WeasyPrint):\n"
        "1. Output ONLY complete valid HTML5 with embedded `<style>` CSS (no markdown fences needed, no prose).\n"
        "2. Use landscape TWO-PAGE MAGAZINE SPREADS after a striking COVER:\n"
        "   - Cover: `@page cover { size: 190mm 250mm; margin: 0; }` on `<section class=\"cover\">` (`page: cover; width: 190mm; height: 250mm; page-break-after: always; position: relative; overflow: hidden;`).\n"
        "     Make the cover a true magazine cover: edge-to-edge full-bleed hero photo (`photo://<first_photo_id>` if available) with dark/gradient readability scrim, bold giant display title at top, edition stamp, and 3-4 teaser callouts overlaid on left/right edges.\n"
        "   - Content Spreads: `@page spread { size: 280mm 198mm; margin: 0; }` on each `<section class=\"spread\">` (`page: spread; width: 280mm; height: 198mm; page-break-after: always; position: relative; overflow: hidden; display: flex;`).\n"
        "     Split each spread into cohesive Left + Right magazine pages with a subtle center spine shadow, rich background textures (CSS `repeating-linear-gradient` stripes, solid editorial color blocks, paper grain, retro window bars), angled overlapping photo frames, rotated Polaroids with tape SVGs, and decorative inline `<svg>` stars/hearts/stamps.\n"
        "3. Vary each spread's composition dramatically! Include bespoke spreads based on the user's real entries: e.g., an editorial Dedication/Letter spread, a Photo Collage / Grid spread, a Highlights/Moments spread, and a Closing Page.\n"
        "4. Reference EVERY user photo using ONLY `src=\"photo://<photo_id>\"`. Never invent photo URLs or fake memories — quote and highlight the user's real notes, captions, dates, moods, and places.\n"
        "5. WeasyPrint CSS safety: Use Flexbox, CSS Grid, `position: absolute`, `transform: rotate(...)`, `border-radius`, `linear-gradient`, `repeating-linear-gradient`, `box-shadow`, and inline `<svg>`. Do NOT use `<script>`, `@import url(...)`, `backdrop-filter`, or external fonts/images. Use rich system/Dejavu/Liberation/Georgia/Courier/Impact font stacks.\n"
        "6. Keep text crisp, never clipped (`overflow: hidden` on `.cover`/`.spread`, safe inner padding, readable contrast)."
    )

    contents: list = [prompt]
    for p in req.photos[:16]:
        try:
            raw_bytes = base64.b64decode(p.base64_data)
            contents.append(types.Part.from_bytes(data=raw_bytes, mime_type=p.mime_type))
        except Exception:
            continue

    try:
        response = client.models.generate_content(
            model=model_name,
            contents=contents,
            config=types.GenerateContentConfig(
                temperature=0.85,
                max_output_tokens=16384,
            ),
        )
    except Exception as exc:
        logger.exception("Gemini generate_content failed for model=%s", model_name)
        raise FrontierGenerationError(f"Gemini ({model_name}) failed: {exc}") from exc

    raw_html = _extract_html_from_response(response.text or "")
    if "<html" not in raw_html.lower() and "<section" not in raw_html.lower():
        logger.error("Gemini returned non-HTML output (len=%d)", len(raw_html))
        raise FrontierGenerationError(
            f"Gemini ({model_name}) returned unexpected output instead of magazine HTML."
        )

    hydrated = sanitize_and_hydrate_html(raw_html, photos_by_id)
    return hydrated, f"frontier:{model_name}"
