import base64
import html
import os
import re
from typing import Dict, List

from app.models import CollectionMemoryPayload, CollectionPhotoPayload, GenerateScrapbookRequest
from app.pipeline.html_sanitizer import sanitize_and_hydrate_html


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
    Deterministic multi-page A5 editorial magazine fallback used when GEMINI_API_KEY
    is not configured (e.g. local dev without keys or CI tests).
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

    pages_html: List[str] = []

    # Page 1: Magazine Cover
    pages_html.append(
        f"""
        <section class="page cover-page">
          <div class="cover-badge">SPECIAL EDITION · {html.escape(date_range)}</div>
          <h1 class="cover-title">{html.escape(req.collection_name.upper())}</h1>
          <p class="cover-sub">{html.escape(req.edition_subtitle or "Curated from your Tap a Day collection")}</p>
          <div class="cover-frame">
            {cover_img_tag}
          </div>
          <div class="cover-footer">
            <span>{len(sorted_memories)} MEMORIES</span>
            <span>{len(req.photos)} FRAMES</span>
          </div>
        </section>
        """
    )

    # Story & Photo Spreads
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
  @page {{
    size: A5;
    margin: 0;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0;
    padding: 0;
    font-family: Georgia, "Times New Roman", serif;
    color: #1E1A18;
    background: #FAF6F0;
  }}
  .page {{
    width: 148mm;
    height: 210mm;
    padding: 14mm;
    page-break-after: always;
    position: relative;
    overflow: hidden;
    background: #FAF6F0;
  }}
  .cover-page {{
    background: {secondary};
    color: #FAF6F0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }}
  .cover-badge {{
    font-family: sans-serif;
    font-size: 8.5pt;
    letter-spacing: 1.8px;
    border-bottom: 1px solid rgba(250,246,240,0.35);
    padding-bottom: 4mm;
  }}
  .cover-title {{
    font-size: 26pt;
    line-height: 1.05;
    margin: 5mm 0 2mm 0;
    letter-spacing: 0.5px;
  }}
  .cover-sub {{
    font-family: sans-serif;
    font-size: 10pt;
    opacity: 0.88;
    margin: 0 0 6mm 0;
  }}
  .cover-frame {{
    width: 100%;
    height: 108mm;
    background: rgba(255,255,255,0.08);
    border: 2px solid {accent};
    padding: 3mm;
    overflow: hidden;
  }}
  .cover-hero {{
    width: 100%;
    height: 100%;
    object-fit: cover;
  }}
  .cover-placeholder {{
    width: 100%;
    height: 100%;
    background: {accent};
    opacity: 0.35;
  }}
  .cover-footer {{
    display: flex;
    justify-content: space-between;
    font-family: sans-serif;
    font-size: 8.5pt;
    letter-spacing: 1.4px;
    padding-top: 4mm;
    border-top: 1px solid rgba(250,246,240,0.35);
  }}
  .spread-header {{
    display: flex;
    justify-content: space-between;
    font-family: sans-serif;
    font-size: 8pt;
    letter-spacing: 1.2px;
    color: {accent};
    border-bottom: 1px solid #DDD4C8;
    padding-bottom: 2.5mm;
    margin-bottom: 4mm;
  }}
  .spread-title {{
    font-size: 17pt;
    margin: 0 0 1.5mm 0;
    color: {secondary};
  }}
  .spread-meta {{
    font-family: sans-serif;
    font-size: 8.5pt;
    color: #6E6259;
    margin-bottom: 3mm;
  }}
  .tags-row {{
    margin-bottom: 4mm;
  }}
  .tag-chip {{
    display: inline-block;
    font-family: sans-serif;
    font-size: 7.5pt;
    padding: 1mm 2.5mm;
    margin-right: 1.5mm;
    border-radius: 3mm;
    background: #EFE7DC;
    color: {secondary};
  }}
  .story-box {{
    border-left: 2.5px solid {accent};
    padding-left: 3.5mm;
    margin-bottom: 5mm;
  }}
  .story-para {{
    font-size: 9.5pt;
    line-height: 1.45;
    margin: 0 0 2mm 0;
  }}
  .photo-grid {{
    display: flex;
    flex-wrap: wrap;
    gap: 4mm;
  }}
  .polaroid {{
    width: 56mm;
    margin: 0;
    padding: 2.5mm 2.5mm 4mm 2.5mm;
    background: #FFFFFF;
    border: 1px solid #DFD6CA;
  }}
  .polaroid img {{
    width: 100%;
    height: 44mm;
    object-fit: cover;
    display: block;
  }}
  .polaroid figcaption {{
    font-family: sans-serif;
    font-size: 7.5pt;
    color: #4D443D;
    margin-top: 2mm;
    text-align: center;
  }}
</style>
</head>
<body>
{''.join(pages_html)}
</body>
</html>"""


def generate_bespoke_magazine_html(req: GenerateScrapbookRequest) -> tuple[str, str]:
    """
    Uses Gemini 2.5 Flash (when GEMINI_API_KEY is present) to design a completely
    bespoke, collection-specific A5 HTML+CSS magazine. Falls back to the
    deterministic editorial generator when no API key is configured or on failure.

    Returns (sanitized_hydrated_html, engine_used).
    """
    photos_by_id = {p.id: p for p in req.photos}
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"

    if api_key:
        try:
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
                "You are an award-winning indie magazine art director & scrapbook designer.\n"
                "Design a UNIQUE, bespoke multi-page A5 print magazine PDF (NOT a generic template) "
                "tailored specifically to the mood, colors, story, and photos of this collection:\n"
                f"Collection: {req.collection_name}\n"
                f"Subtitle: {req.edition_subtitle or 'Personal Collection Issue'}\n"
                f"Style hint: {req.style_hint or 'Choose an original aesthetic matching the photos and notes'}\n\n"
                "MEMORIES:\n" + "\n".join(memory_lines) + "\n\n"
                "PHOTOS:\n" + ("\n".join(photo_lines) if photo_lines else "(no photos)") + "\n\n"
                "STRICT TECHNICAL RULES:\n"
                "1. Output ONLY complete, valid HTML5 with embedded <style> CSS.\n"
                "2. Set `@page { size: A5; margin: 0; }` and make every `<section class=\"page\">` "
                "exactly `width: 148mm; height: 210mm; page-break-after: always; overflow: hidden;`.\n"
                "3. Reference EVERY user photo using ONLY `src=\"photo://<photo_id>\"` (never external URLs).\n"
                "4. Use creative, bespoke visual elements: editorial mastheads, color blocks from the photos' "
                "dominant_color values, inline `<svg>` tape/stars/stamps/vinyls/retro window frames, rotated polaroids, "
                "pull-quotes from the user's real notes (never invent fake facts).\n"
                "5. Do NOT include any `<script>` tags or external `http(s)://` links or `@import` URLs.\n"
            )

            contents: list = [prompt]
            for p in req.photos[:16]:
                try:
                    raw_bytes = base64.b64decode(p.base64_data)
                    contents.append(
                        types.Part.from_bytes(data=raw_bytes, mime_type=p.mime_type)
                    )
                except Exception:
                    continue

            response = client.models.generate_content(
                model=model_name,
                contents=contents,
            )
            raw_html = _extract_html_from_response(response.text or "")
            if "<html" in raw_html.lower() or "<section" in raw_html.lower():
                hydrated = sanitize_and_hydrate_html(raw_html, photos_by_id)
                return hydrated, f"frontier:{model_name}"
        except Exception:
            pass

    fallback_html = build_deterministic_magazine_html(req)
    return sanitize_and_hydrate_html(fallback_html, photos_by_id), "deterministic"
