import base64
import html
import zlib
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

from app.models import CollectionPhotoPayload, GenerateScrapbookRequest
from app.pipeline.image_utils import infer_photo_orientation

_FONTS_DIR = Path(__file__).resolve().parents[2] / "assets" / "fonts"

_FONT_SPECS: List[Tuple[str, str, int, str]] = [
    ("Playfair Display", "PlayfairDisplay-Regular.ttf", 400, "normal"),
    ("Playfair Display", "PlayfairDisplay-Bold.ttf", 700, "normal"),
    ("Playfair Display", "PlayfairDisplay-Italic.ttf", 400, "italic"),
    ("Lora", "Lora_400Regular.ttf", 400, "normal"),
    ("Lora", "Lora_700Bold.ttf", 700, "normal"),
    ("Lora", "Lora_400Regular_Italic.ttf", 400, "italic"),
    ("Indie Flower", "IndieFlower_400Regular.ttf", 400, "normal"),
    ("Space Mono", "SpaceMono-Regular.ttf", 400, "normal"),
    ("Space Mono", "SpaceMono-Bold.ttf", 700, "normal"),
]

_FOCAL_POINT_POSITIONS: Dict[str, str] = {
    "top": "50% 15%",
    "center": "50% 50%",
    "bottom": "50% 85%",
    "left": "20% 50%",
    "right": "80% 50%",
}


@lru_cache(maxsize=1)
def _build_font_face_css() -> str:
    """Embed vendored TTF fonts as base64 data URIs for offline LocalOnlyURLFetcher compatibility."""
    rules: List[str] = []
    for family, filename, weight, style in _FONT_SPECS:
        font_path = _FONTS_DIR / filename
        if not font_path.is_file():
            continue
        encoded = base64.b64encode(font_path.read_bytes()).decode("ascii")
        rules.append(
            f'@font-face {{ font-family: "{family}"; '
            f'src: url("data:font/ttf;base64,{encoded}") format("truetype"); '
            f"font-weight: {weight}; font-style: {style}; }}"
        )
    return "\n  ".join(rules)


def _esc(val: Any) -> str:
    return html.escape(str(val or ""))


def _safe_hex(color: Any, fallback: str) -> str:
    s = str(color or "").strip()
    if len(s) in (4, 7) and s.startswith("#") and all(
        c in "0123456789abcdefABCDEF" for c in s[1:]
    ):
        return s
    return fallback


def get_readable_ink(bg_hex: str) -> str:
    """
    Compute WCAG 2.x relative luminance for `bg_hex` and return `#1B1817` (charcoal ink)
    or `#FFFDF7` (archival cream) whichever yields higher contrast.
    """
    cleaned = _safe_hex(bg_hex, "#FFFDF7")[1:]
    if len(cleaned) == 3:
        cleaned = "".join(ch * 2 for ch in cleaned)
    r, g, b = (int(cleaned[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

    def _linearize(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    lum = 0.2126 * _linearize(r) + 0.7152 * _linearize(g) + 0.0722 * _linearize(b)
    # Luminance of #1B1817 is ~0.0091; luminance of #FFFDF7 is ~0.9854.
    contrast_dark = (lum + 0.05) / (0.0091 + 0.05)
    contrast_light = (0.9854 + 0.05) / (lum + 0.05)
    return "#1B1817" if contrast_dark >= contrast_light else "#FFFDF7"


def focal_point_to_object_position(focal_point: Optional[str]) -> str:
    key = str(focal_point or "center").strip().lower()
    return _FOCAL_POINT_POSITIONS.get(key, "50% 50%")


def _resolve_caption(
    photo: Optional[CollectionPhotoPayload],
    photo_captions: Dict[str, str],
    fallback: str,
) -> str:
    if photo is None:
        return fallback
    user_caption = (photo.caption or "").strip()
    if user_caption:
        return user_caption
    ai_caption = str(photo_captions.get(photo.id) or "").strip()
    return ai_caption or fallback


def _photo_tag(
    photo: CollectionPhotoPayload | None,
    css_class: str = "",
    alt: str = "Memory photo",
    fallback_bg: str = "#E8DFD3",
    fallback_label: str = "",
    focal_points: Optional[Dict[str, str]] = None,
) -> str:
    if photo is not None:
        fp = (focal_points or {}).get(photo.id) or photo.focal_point or "center"
        obj_pos = focal_point_to_object_position(fp)
        return (
            f'<img class="{_esc(css_class)}" src="photo://{_esc(photo.id)}" '
            f'alt="{_esc(alt)}" style="object-position:{obj_pos};" />'
        )
    safe_bg = _safe_hex(fallback_bg, "#E8DFD3")
    ink_color = get_readable_ink(safe_bg)
    return (
        f'<div class="{_esc(css_class)} photo-fallback" '
        f'style="background:{safe_bg};color:{ink_color};">'
        f'<span>{_esc(fallback_label)}</span></div>'
    )


def _cover_svg_decor(accent: str) -> str:
    return f"""
    <svg width="42" height="42" viewBox="0 0 42 42" style="position:absolute;top:14mm;right:14mm;">
      <path d="M21 2 L24.5 17.5 L40 21 L24.5 24.5 L21 40 L17.5 24.5 L2 21 L17.5 17.5 Z" fill="{accent}"/>
    </svg>"""


def _star_svg(color: str, size: str = "24", style: str = "") -> str:
    return (
        f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" style="{style}">'
        f'<path d="M12 1.5 L14.8 8.8 L22.5 9.2 L16.5 14 L18.5 21.5 L12 17.2 L5.5 21.5 L7.5 14 L1.5 9.2 L9.2 8.8 Z" fill="{color}"/>'
        f"</svg>"
    )


def _heart_svg(color: str, size: str = "22", style: str = "") -> str:
    return (
        f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" style="{style}">'
        f'<path d="M12 21s-7.5-4.7-9.6-9.1C.8 8.4 2.8 4.5 6.6 4.5c2.1 0 3.9 1.1 5.4 2.8 1.5-1.7 3.3-2.8 5.4-2.8 3.8 0 5.8 3.9 4.2 7.4C19.5 16.3 12 21 12 21z" fill="none" stroke="{color}" stroke-width="2.2"/>'
        f"</svg>"
    )


def _vinyl_disc_svg(
    photos: List[CollectionPhotoPayload],
    accent: str,
    focal_points: Optional[Dict[str, str]] = None,
) -> str:
    thumbs = ""
    slots = [(52, 40), (145, 38), (185, 118), (140, 188), (50, 178)]
    for i, (x, y) in enumerate(slots):
        if i < len(photos):
            p = photos[i]
            fp = (focal_points or {}).get(p.id) or p.focal_point or "center"
            obj_pos = focal_point_to_object_position(fp)
            thumbs += (
                f'<div style="position:absolute;left:{x}px;top:{y}px;width:54px;height:54px;'
                f'border:3px solid #FFFDF7;background:#1A1A1A;overflow:hidden;">'
                f'<img src="photo://{_esc(p.id)}" style="width:100%;height:100%;object-fit:cover;object-position:{obj_pos};" /></div>'
            )
    return f"""
    <div style="position:relative;width:270px;height:270px;margin:0 auto;">
      <svg width="270" height="270" viewBox="0 0 270 270" style="display:block;">
        <circle cx="135" cy="135" r="130" fill="#171618"/>
        <circle cx="135" cy="135" r="118" fill="none" stroke="#2D2B30" stroke-width="1.2"/>
        <circle cx="135" cy="135" r="102" fill="none" stroke="#2D2B30" stroke-width="1"/>
        <circle cx="135" cy="135" r="86" fill="none" stroke="#2D2B30" stroke-width="1.2"/>
        <circle cx="135" cy="135" r="70" fill="none" stroke="#2D2B30" stroke-width="1"/>
        <circle cx="135" cy="135" r="46" fill="{accent}"/>
        <circle cx="135" cy="135" r="40" fill="#FAF6EE"/>
        <circle cx="135" cy="135" r="7" fill="#171618"/>
      </svg>
      {thumbs}
    </div>"""


def _typewriter_svg(body_color: str, accent: str) -> str:
    return f"""
    <svg width="260" height="106" viewBox="0 0 260 106" style="display:block;margin:-6mm auto 0 auto;">
      <rect x="20" y="6" width="220" height="16" rx="4" fill="#2A2B2E"/>
      <rect x="8" y="20" width="244" height="76" rx="14" fill="{body_color}" stroke="#1E2833" stroke-width="2"/>
      <rect x="34" y="26" width="192" height="20" rx="4" fill="#1C232B"/>
      <rect x="28" y="54" width="204" height="32" rx="6" fill="#1D2228"/>
      <circle cx="48" cy="64" r="5" fill="#F4F1EA"/><circle cx="66" cy="64" r="5" fill="#F4F1EA"/>
      <circle cx="84" cy="64" r="5" fill="#F4F1EA"/><circle cx="102" cy="64" r="5" fill="#F4F1EA"/>
      <circle cx="120" cy="64" r="5" fill="#F4F1EA"/><circle cx="138" cy="64" r="5" fill="#F4F1EA"/>
      <circle cx="156" cy="64" r="5" fill="#F4F1EA"/><circle cx="174" cy="64" r="5" fill="#F4F1EA"/>
      <circle cx="192" cy="64" r="5" fill="#F4F1EA"/><circle cx="210" cy="64" r="5" fill="#F4F1EA"/>
      <circle cx="56" cy="78" r="5" fill="#F4F1EA"/><circle cx="74" cy="78" r="5" fill="#F4F1EA"/>
      <rect x="90" y="74" width="80" height="8" rx="4" fill="{accent}"/>
      <circle cx="186" cy="78" r="5" fill="#F4F1EA"/><circle cx="204" cy="78" r="5" fill="#F4F1EA"/>
    </svg>"""


def _paper_grain_svg(uid: str, width: str = "100%", height: str = "100%") -> str:
    safe_uid = "".join(c if c.isalnum() or c in "_-" else "_" for c in str(uid))
    return (
        f'<svg class="paper-grain" width="{width}" height="{height}" '
        f'style="position:absolute;left:0;top:0;width:100%;height:100%;opacity:0.04;pointer-events:none;z-index:0;">'
        f'<filter id="grain_{safe_uid}">'
        f'<feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="3" stitchTiles="stitch"/>'
        f'</filter>'
        f'<rect width="100%" height="100%" filter="url(#grain_{safe_uid})"/>'
        f'</svg>'
    )


def _washi_tape_svg(color: str, tilt: float = -3.0, left: str = "16mm") -> str:
    safe_color = _safe_hex(color, "#E64980")
    return (
        f'<svg class="washi-tape-svg" width="68" height="18" viewBox="0 0 68 18" '
        f'style="position:absolute;top:-2.8mm;left:{left};opacity:0.74;transform:rotate({tilt:.1f}deg);z-index:3;">'
        f'<g>'
        f'<path d="M2 2 L65 1 L62 6 L66 11 L63 16 L4 17 L1 12 L5 7 Z" fill="{safe_color}"/>'
        f'<path d="M8 5 L58 4 M10 12 L55 11" stroke="#FFFDF7" stroke-opacity="0.38" stroke-width="0.9"/>'
        f'</g></svg>'
    )


def _polaroid_rotation(photo_id: Optional[str], idx: int) -> float:
    if photo_id:
        crc = zlib.crc32(photo_id.encode("utf-8"))
        return round(((crc % 361) / 100.0) - 1.8, 2)
    return -1.4 if idx % 2 == 0 else 1.4


def _format_date_span(req: GenerateScrapbookRequest) -> str:
    dates = sorted(str(m.date).strip() for m in req.memories if str(m.date or "").strip())
    if not dates:
        return "ARCHIVE"
    if len(dates) == 1 or dates[0] == dates[-1]:
        return dates[0]
    return f"{dates[0]} – {dates[-1]}"


def _css_str(val: str) -> str:
    return (
        str(val or "")
        .replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("\r", " ")
        .replace("\n", " ")
    )


_BUSY_SPREAD_KINDS = {
    "film_contact_sheet",
    "editorial_collage",
    "daily_pixel",
    "milestone_timeline",
    "vinyl_tracks",
}
_CALM_SPREAD_KINDS = {"quiet_feature", "striped_letter", "postcard_menu"}

_SPREAD_SLOT_ORIENTATIONS: Dict[str, List[str]] = {
    "daily_pixel": ["portrait", "landscape", "landscape", "portrait", "portrait"],
    "vinyl_tracks": ["square", "square", "square", "square", "landscape"],
    "striped_letter": ["portrait", "portrait"],
    "milestone_timeline": ["square", "square", "square", "square", "portrait"],
    "postcard_menu": ["landscape", "landscape"],
    "film_contact_sheet": ["square", "square", "square", "square"],
    "editorial_collage": ["portrait", "portrait", "portrait"],
    "quiet_feature": ["portrait"],
}


def pace_spreads(
    spreads_cfg: Sequence[Dict[str, Any]],
    req: GenerateScrapbookRequest,
) -> List[Dict[str, Any]]:
    """
    Enforce visual pacing so busy, multi-element spreads alternate with calmer
    breather spreads (`quiet_feature`, `striped_letter`, `postcard_menu`).
    """
    raw = [dict(sp) for sp in (spreads_cfg or [])[:6]]
    if len(raw) <= 1:
        return raw

    paced: List[Dict[str, Any]] = []
    remaining = list(raw)

    while remaining:
        current = remaining.pop(0)
        cur_kind = str(current.get("kind") or "editorial_collage").lower()
        prev_kind = str(paced[-1].get("kind") or "editorial_collage").lower() if paced else ""

        if paced and cur_kind in _BUSY_SPREAD_KINDS and prev_kind in _BUSY_SPREAD_KINDS:
            # Prefer pulling an upcoming calm spread in between two busy spreads.
            calm_idx = next(
                (
                    i
                    for i, cand in enumerate(remaining)
                    if str(cand.get("kind") or "").lower() in _CALM_SPREAD_KINDS
                ),
                None,
            )
            if calm_idx is not None:
                paced.append(remaining.pop(calm_idx))
            else:
                # Synthesize a quiet breather spread from the next spread's pull quote & photo.
                borrowed_ids = list(current.get("photo_ids") or [])
                breather_photos = borrowed_ids[:1]
                if len(borrowed_ids) > 1:
                    current["photo_ids"] = borrowed_ids[1:]
                paced.append(
                    {
                        "kind": "quiet_feature",
                        "kicker": "INTERLUDE",
                        "headline": current.get("headline") or req.collection_name,
                        "pull_quote": current.get("pull_quote")
                        or current.get("story")
                        or req.edition_subtitle
                        or req.collection_name,
                        "story": current.get("kicker") or "",
                        "photo_ids": breather_photos,
                        "palette_swatches": current.get("palette_swatches") or [],
                        "list_items": [],
                    }
                )
        paced.append(current)

    return paced


def compose_magazine_html(req: GenerateScrapbookRequest, art: Dict[str, Any]) -> str:
    """
    Renders a bespoke, high-craft multi-spread editorial print magazine from
    Gemini's structured Art Direction JSON + user photos/notes.
    """
    photos_by_id = {p.id: p for p in req.photos}
    all_photos = list(req.photos)
    orientations_by_id: Dict[str, str] = {
        p.id: infer_photo_orientation(p) for p in all_photos
    }

    focal_points_map: Dict[str, str] = {}
    for p in all_photos:
        if p.focal_point:
            focal_points_map[p.id] = p.focal_point
    raw_focal_points = art.get("focal_points")
    if isinstance(raw_focal_points, dict):
        for k, v in raw_focal_points.items():
            if isinstance(k, str) and isinstance(v, str):
                focal_points_map[k] = v

    photo_captions_map: Dict[str, str] = {}
    raw_photo_captions = art.get("photo_captions")
    if isinstance(raw_photo_captions, dict):
        for k, v in raw_photo_captions.items():
            if isinstance(k, str) and isinstance(v, str) and v.strip():
                photo_captions_map[k] = v.strip()

    pal = art.get("palette") or {}
    bg_dark = _safe_hex(pal.get("cover_bg"), "#1E1924")
    accent = _safe_hex(pal.get("accent"), "#E64980")
    secondary = _safe_hex(pal.get("secondary"), "#3B6EA5")
    pop_yellow = _safe_hex(pal.get("pop_yellow"), "#F7EE99")
    paper = _safe_hex(pal.get("paper"), "#FAF5EC")
    ink = _safe_hex(pal.get("ink"), "#1B1817")

    cover_cfg = art.get("cover") or {}
    masthead_top = _esc(cover_cfg.get("masthead_top") or req.collection_name.upper())
    masthead_sub = _esc(cover_cfg.get("masthead_sub") or "MAGAZINE")
    edition_stamp = _esc(cover_cfg.get("edition_stamp") or (req.edition_subtitle or "SPECIAL EDITION").upper())
    year_badge = _esc(cover_cfg.get("year_badge") or (req.memories[0].date[:4] if req.memories else "2026"))
    callouts = cover_cfg.get("callouts") or [
        {"label": "CURATED", "text": f"{len(req.memories)} MEMORIES"},
        {"label": "ARCHIVE", "text": f"{len(req.photos)} FRAMES"},
    ]

    hero_id = str(cover_cfg.get("hero_photo_id") or "").strip()
    cover_photo: Optional[CollectionPhotoPayload] = photos_by_id.get(hero_id)
    if cover_photo is None and all_photos:
        portrait_first = [
            p for p in all_photos if orientations_by_id.get(p.id) in ("portrait", "square")
        ]
        cover_photo = portrait_first[0] if portrait_first else all_photos[0]

    used_photo_ids: set[str] = set()
    hero_reserved = bool(cover_photo is not None and len(all_photos) >= 4)
    if hero_reserved and cover_photo is not None:
        used_photo_ids.add(cover_photo.id)

    def pick_photos(
        ids: Sequence[str],
        count: int,
        desired_orientations: Optional[Sequence[str]] = None,
    ) -> List[CollectionPhotoPayload]:
        chosen: List[CollectionPhotoPayload] = []
        requested_ids = [pid for pid in (ids or []) if pid in photos_by_id]

        def _eligible(p: CollectionPhotoPayload) -> bool:
            if p.id in used_photo_ids:
                return False
            if hero_reserved and cover_photo is not None and p.id == cover_photo.id:
                return False
            return True

        for slot_idx in range(count):
            target_ori = (
                desired_orientations[slot_idx]
                if desired_orientations and slot_idx < len(desired_orientations)
                else None
            )
            req_pool = [photos_by_id[pid] for pid in requested_ids if _eligible(photos_by_id[pid])]
            rem_pool = [p for p in all_photos if _eligible(p) and p not in req_pool]
            combined = req_pool + rem_pool
            if not combined:
                break

            picked: Optional[CollectionPhotoPayload] = None
            if target_ori:
                for cand in combined:
                    if orientations_by_id.get(cand.id) == target_ori:
                        picked = cand
                        break
            if picked is None:
                picked = combined[0]

            chosen.append(picked)
            used_photo_ids.add(picked.id)

        # For tiny collections (< 4 photos), allow reuse across spreads rather than blank spreads.
        if not chosen and all_photos and len(all_photos) < 4:
            for slot_idx in range(min(count, len(all_photos))):
                target_ori = (
                    desired_orientations[slot_idx]
                    if desired_orientations and slot_idx < len(desired_orientations)
                    else None
                )
                unused_here = [p for p in all_photos if p not in chosen]
                if not unused_here:
                    break
                match = next(
                    (p for p in unused_here if target_ori and orientations_by_id.get(p.id) == target_ori),
                    unused_here[0],
                )
                chosen.append(match)

        return chosen

    if cover_photo:
        cover_fp = focal_points_map.get(cover_photo.id) or cover_photo.focal_point or "center"
        cover_pos = focal_point_to_object_position(cover_fp)
        cover_bg_layer = (
            f'<img src="photo://{_esc(cover_photo.id)}" '
            f'style="position:absolute;left:0;top:0;width:190mm;height:250mm;'
            f'object-fit:cover;object-position:{cover_pos};" />'
        )
    else:
        cover_bg_layer = (
            f'<div style="position:absolute;left:0;top:0;width:190mm;height:250mm;'
            f'background:linear-gradient(145deg, {bg_dark} 0%, {secondary} 55%, {accent} 100%);"></div>'
        )

    left_callouts = "".join(
        f'<div class="cover-callout"><span class="callout-kicker">{_esc(c.get("label"))}</span>'
        f'<span class="callout-val">{_esc(c.get("text"))}</span></div>'
        for c in callouts[:2]
    )
    right_callouts = "".join(
        f'<div class="cover-callout right"><span class="callout-kicker">{_esc(c.get("label"))}</span>'
        f'<span class="callout-val">{_esc(c.get("text"))}</span></div>'
        for c in callouts[2:4]
    )

    cover_html = f"""
    <section class="cover">
      {cover_bg_layer}
      <div class="cover-scrim-top"></div>
      <div class="cover-scrim-bottom"></div>
      {_cover_svg_decor(accent)}
      <div class="cover-inner">
        <div class="cover-top">
          <div class="cover-edition-row">
            <span>{_esc(edition_stamp)}</span>
            <span>ISSUE {_esc(year_badge)}</span>
          </div>
          <h1 class="cover-masthead">{masthead_top}</h1>
          <div class="cover-masthead-sub">{masthead_sub}</div>
        </div>
        <div class="cover-bottom-grid">
          <div class="cover-col">{left_callouts}</div>
          <div class="cover-col right">{right_callouts}</div>
        </div>
      </div>
    </section>
    """

    spreads_cfg = pace_spreads(art.get("spreads") or [], req)
    spreads_html: List[str] = []
    date_span = _format_date_span(req)
    paper_ink = get_readable_ink(paper)

    for idx, sp in enumerate(spreads_cfg):
        kind = str(sp.get("kind") or "editorial_collage").lower()
        headline = _esc(sp.get("headline") or req.collection_name)
        kicker = _esc(sp.get("kicker") or f"CHAPTER {idx + 1:02d}")
        story = _esc(sp.get("story") or "")
        quote = _esc(sp.get("pull_quote") or "")
        items = sp.get("list_items") or []
        desired_oris = _SPREAD_SLOT_ORIENTATIONS.get(
            kind, _SPREAD_SLOT_ORIENTATIONS["editorial_collage"]
        )
        sp_photos = pick_photos(
            sp.get("photo_ids") or [],
            len(desired_oris),
            desired_oris,
        )
        swatch_palette = [
            _safe_hex(c, accent)
            for c in (sp.get("palette_swatches") or [bg_dark, accent, secondary, pop_yellow, "#E8A0BF", "#9BB8CD"])
        ]
        accent_ink = get_readable_ink(accent)
        secondary_ink = get_readable_ink(secondary)
        pop_ink = get_readable_ink(pop_yellow)
        dark_ink = get_readable_ink(bg_dark)

        if kind == "quiet_feature":
            q_photo = sp_photos[0] if sp_photos else None
            q_cap = _esc(_resolve_caption(q_photo, photo_captions_map, headline))
            q_quote = quote or headline
            spreads_html.append(
                f"""
                <section class="spread" style="background:{paper};color:{paper_ink};">
                  {_paper_grain_svg(f"quiet_{idx}")}
                  <div class="half-page" style="background:{paper};color:{paper_ink};padding:18mm;display:flex;flex-direction:column;justify-content:space-between;z-index:1;">
                    <div class="ed-kicker" style="color:{accent};">{kicker}</div>
                    <div class="quiet-quote-block">
                      <div class="quiet-rule" style="background:{accent};"></div>
                      <blockquote class="quiet-pull-quote" style="color:{bg_dark};">“{q_quote}”</blockquote>
                      {f'<p class="quiet-story">{story}</p>' if story and story != q_quote else ""}
                    </div>
                    <div class="page-foot"><span>{_esc(req.collection_name.upper())}</span><span>FEATURE</span></div>
                  </div>
                  <div class="spine" style="z-index:1;"></div>
                  <div class="half-page" style="background:{paper};color:{paper_ink};padding:15mm;display:flex;flex-direction:column;justify-content:center;align-items:center;z-index:1;">
                    <figure class="quiet-photo-card" style="border:1px solid {ink};">
                      {_washi_tape_svg(accent, -2.2, "34mm")}
                      <div class="quiet-photo-box">
                        {_photo_tag(q_photo, "quiet-photo-img", q_cap, secondary, headline, focal_points=focal_points_map)}
                      </div>
                      <figcaption>{q_cap}</figcaption>
                    </figure>
                  </div>
                </section>
                """
            )
        elif kind == "daily_pixel":
            swatches_html = "".join(
                f'<span class="px-swatch" style="background:{c};"></span>'
                for c in swatch_palette[:8]
            )
            p_hero = sp_photos[0] if len(sp_photos) > 0 else None
            p_top = sp_photos[1] if len(sp_photos) > 1 else None
            p_bot = sp_photos[2] if len(sp_photos) > 2 else None
            mini_photos = sp_photos[3:7]
            if mini_photos:
                grid_imgs = "".join(
                    f'<div class="px-thumb">{_photo_tag(p, "px-thumb-img", _resolve_caption(p, photo_captions_map, headline), swatch_palette[i % len(swatch_palette)], str(i+1), focal_points=focal_points_map)}</div>'
                    for i, p in enumerate(mini_photos)
                )
            else:
                grid_imgs = "".join(
                    f'<div class="px-thumb" style="background:{swatch_palette[i % len(swatch_palette)]};"></div>'
                    for i in range(4)
                )
            hero_left = _photo_tag(
                p_hero,
                "px-hero-img",
                _resolve_caption(p_hero, photo_captions_map, headline),
                accent,
                kicker,
                focal_points=focal_points_map,
            )
            right_top = _photo_tag(
                p_top,
                "px-pop-img",
                _resolve_caption(p_top, photo_captions_map, headline),
                secondary,
                "FRAME 02",
                focal_points=focal_points_map,
            )
            right_bottom = _photo_tag(
                p_bot,
                "px-pop-img",
                _resolve_caption(p_bot, photo_captions_map, headline),
                accent,
                quote[:60] or kicker,
                focal_points=focal_points_map,
            )
            spreads_html.append(
                f"""
                <section class="spread" style="background:{paper};">
                  {_paper_grain_svg(f"pixel_{idx}")}
                  <div class="half-page" style="background:{paper};padding:10mm;z-index:1;">
                    <div class="px-top-title">{headline}</div>
                    <div class="px-win">
                      <div class="px-winbar" style="background:{secondary};color:{secondary_ink};">
                        <span>untitled - Paint</span>
                        <span class="px-winbtns">[ _ ] [ x ]</span>
                      </div>
                      <div class="px-menubar">File &nbsp; Edit &nbsp; View &nbsp; Image &nbsp; Help</div>
                      <div class="px-body">
                        <div class="px-toolbox">
                          <div class="px-tool active" style="background:{pop_yellow};color:{pop_ink};">★</div>
                          <div class="px-tool">✎</div>
                          <div class="px-tool">A</div>
                          <div class="px-tool">▢</div>
                          <div class="px-tool">○</div>
                        </div>
                        <div class="px-canvas">
                          <div class="px-hero-wrap">{hero_left}</div>
                          <div class="px-mini-grid">{grid_imgs}</div>
                        </div>
                      </div>
                      <div class="px-palrow">
                        <div class="px-swatches">{swatches_html}</div>
                        <div class="px-pixel-label">{kicker}</div>
                      </div>
                    </div>
                    <p class="px-caption">“{quote or story}”</p>
                  </div>
                  <div class="spine"></div>
                  <div class="half-page" style="background:{pop_yellow};color:{pop_ink};padding:10mm;">
                    {_star_svg(accent, "26", "position:absolute;top:7mm;right:8mm;")}
                    {_star_svg(secondary, "20", "position:absolute;bottom:10mm;left:8mm;")}
                    <div class="px-frame-card" style="background:{secondary};border:5px solid {accent};">
                      {right_top}
                    </div>
                    <div class="px-frame-card lower" style="background:#FFFFFF;border:4px solid {ink};">
                      {right_bottom}
                    </div>
                    <div class="px-bottom-story">{story}</div>
                  </div>
                </section>
                """
            )
        elif kind == "vinyl_tracks":
            track_card_bg = "#F7A8C4"
            track_ink = get_readable_ink(track_card_bg)
            rows_html = "".join(
                f'<div class="track-row" style="color:{track_ink};"><span class="track-num">{i + 1:02d}</span>'
                f'<span class="track-name">{_esc(it.get("title") if isinstance(it, dict) else it)}</span>'
                f'<span class="track-meta">{_esc(it.get("meta") if isinstance(it, dict) else "")}</span></div>'
                for i, it in enumerate(items[:5])
            )
            if not rows_html:
                rows_html = (
                    f'<div class="track-row" style="color:{track_ink};"><span class="track-num">01</span><span class="track-name">{headline}</span><span class="track-meta">{kicker}</span></div>'
                    f'<div class="track-row" style="color:{track_ink};"><span class="track-num">02</span><span class="track-name">{quote or story[:48]}</span><span class="track-meta">ARCHIVE</span></div>'
                )
            disc_photos = sp_photos[:-1] if len(sp_photos) >= 2 else sp_photos
            right_vinyl_photo = sp_photos[-1] if len(sp_photos) >= 2 else None
            spreads_html.append(
                f"""
                <section class="spread" style="background:{pop_yellow};color:{pop_ink};">
                  <div class="half-page" style="background:{pop_yellow};color:{pop_ink};padding:11mm;">
                    {_star_svg("#91B8F2", "28", "position:absolute;top:9mm;left:10mm;")}
                    <div class="vinyl-title" style="color:{pop_ink};">{headline}</div>
                    {_vinyl_disc_svg(disc_photos, accent, focal_points=focal_points_map)}
                    <div class="track-card" style="background:{track_card_bg};color:{track_ink};">
                      {rows_html}
                    </div>
                  </div>
                  <div class="spine"></div>
                  <div class="half-page" style="background:{pop_yellow};color:{pop_ink};padding:11mm;">
                    {_star_svg(accent, "24", "position:absolute;top:10mm;right:12mm;")}
                    <div class="vinyl-right-head" style="color:{pop_ink};">{kicker}</div>
                    <div class="vinyl-tag-pill" style="background:{accent};color:{accent_ink};">{edition_stamp}</div>
                    <div class="vinyl-notes-panel" style="background:{accent};color:{accent_ink};">
                      <p class="vinyl-story" style="color:{accent_ink};">{story}</p>
                      <div class="vinyl-photo-wrap">{_photo_tag(right_vinyl_photo, "vinyl-photo-img", _resolve_caption(right_vinyl_photo, photo_captions_map, headline), secondary, headline, focal_points=focal_points_map)}</div>
                      <div class="vinyl-quote-box">“{quote or headline}”</div>
                    </div>
                  </div>
                </section>
                """
            )
        elif kind == "striped_letter":
            p_left = sp_photos[0] if len(sp_photos) > 0 else None
            p_right = sp_photos[1] if len(sp_photos) > 1 else None
            stripe_svg_bg = f"""
            <svg width="280mm" height="198mm" viewBox="0 0 1058 748" style="position:absolute;left:0;top:0;z-index:0;">
              <defs>
                <pattern id="st_{idx}" width="28" height="28" patternUnits="userSpaceOnUse">
                  <rect width="14" height="28" fill="{secondary}" fill-opacity="0.42"/>
                  <rect x="14" width="14" height="28" fill="#FBF8F3"/>
                </pattern>
              </defs>
              <rect width="1058" height="748" fill="url(#st_{idx})"/>
            </svg>"""
            spreads_html.append(
                f"""
                <section class="spread" style="background:#FBF8F3;">
                  {stripe_svg_bg}
                  <div class="half-page" style="padding:11mm;z-index:1;">
                    {_star_svg(accent, "22", "position:absolute;top:8mm;right:8mm;")}
                    <div class="stripe-kicker">{kicker}</div>
                    <div class="stripe-headline" style="color:{accent};">{headline}</div>
                    <div class="locket-pair">
                      <div class="locket-frame left">{_photo_tag(p_left, "locket-img", _resolve_caption(p_left, photo_captions_map, headline), "#E8DFD3", "I", focal_points=focal_points_map)}</div>
                      <div class="locket-frame right">{_photo_tag(p_right, "locket-img", _resolve_caption(p_right, photo_captions_map, headline), "#E8DFD3", "II", focal_points=focal_points_map)}</div>
                    </div>
                    <div class="stripe-quote-card" style="background:rgba(251,248,243,0.94);border:1.5px solid {secondary};">
                      “{quote or headline}”
                    </div>
                  </div>
                  <div class="spine" style="z-index:1;"></div>
                  <div class="half-page" style="padding:11mm;display:flex;flex-direction:column;justify-content:space-between;z-index:1;">
                    <div class="letter-sheet">
                      <div class="letter-meta"><span>ISSUE NO. {idx + 1:03d}</span><span>{edition_stamp}</span></div>
                      <div class="letter-heading">{headline}</div>
                      <p class="letter-body">{story}</p>
                      <div class="letter-hearts">{_heart_svg(accent, "18")} {_heart_svg(accent, "15")} {_heart_svg(accent, "18")}</div>
                    </div>
                    {_typewriter_svg(secondary, accent)}
                  </div>
                </section>
                """
            )
        elif kind == "milestone_timeline":
            node_photos = sp_photos[:-1] if len(sp_photos) >= 2 else []
            hero_tl_photo = sp_photos[-1] if sp_photos else None
            milestone_cards = ""
            for i, it in enumerate((items or [{"title": headline, "meta": kicker}])[:4]):
                m_photo = node_photos[i] if i < len(node_photos) else None
                m_title = _esc(it.get("title") if isinstance(it, dict) else it)
                m_meta = _esc(it.get("meta") if isinstance(it, dict) else kicker)
                milestone_cards += f"""
                <div class="tl-node">
                  <div class="tl-badge" style="background:{accent};color:{accent_ink};">0{i + 1}</div>
                  <div class="tl-card">
                    <div class="tl-photo">{_photo_tag(m_photo, "tl-img", m_title, secondary, f"YR 0{i+1}", focal_points=focal_points_map)}</div>
                    <div class="tl-text">
                      <div class="tl-meta" style="color:{accent};">{m_meta}</div>
                      <div class="tl-title">{m_title}</div>
                    </div>
                  </div>
                </div>
                """
            hero_tl = _photo_tag(
                hero_tl_photo,
                "tl-hero-img",
                _resolve_caption(hero_tl_photo, photo_captions_map, headline),
                secondary,
                headline,
                focal_points=focal_points_map,
            )
            spreads_html.append(
                f"""
                <section class="spread" style="background:{paper};">
                  {_paper_grain_svg(f"tl_{idx}")}
                  <div class="half-page" style="background:{paper};padding:11mm;display:flex;flex-direction:column;justify-content:space-between;z-index:1;">
                    <div>
                      <div class="ed-kicker" style="color:{accent};">{kicker}</div>
                      <h2 class="tl-headline" style="color:{bg_dark};">{headline}</h2>
                      <div class="tl-rail">{milestone_cards}</div>
                    </div>
                    <div class="page-foot"><span>{_esc(req.collection_name.upper())}</span><span>TIMELINE</span></div>
                  </div>
                  <div class="spine"></div>
                  <div class="half-page" style="background:{bg_dark};color:{dark_ink};padding:12mm;display:flex;flex-direction:column;justify-content:space-between;">
                    <div class="tl-right-frame" style="border:2px solid {accent};">{hero_tl}</div>
                    <div>
                      <blockquote class="tl-quote" style="border-left:3px solid {accent};color:{dark_ink};">“{quote or headline}”</blockquote>
                      <p class="tl-story" style="color:{dark_ink};">{story}</p>
                    </div>
                  </div>
                </section>
                """
            )
        elif kind == "postcard_menu":
            menu_rows = "".join(
                f'<div class="menu-row"><span class="menu-item">{_esc(it.get("title") if isinstance(it, dict) else it)}</span>'
                f'<span class="menu-dots"></span>'
                f'<span class="menu-meta">{_esc(it.get("meta") if isinstance(it, dict) else "")}</span></div>'
                for it in (items[:6] or [{"title": headline, "meta": kicker}])
            )
            pc_top = sp_photos[0] if len(sp_photos) > 0 else None
            pc_bot = sp_photos[1] if len(sp_photos) > 1 else None
            pc_top_cap = _esc(_resolve_caption(pc_top, photo_captions_map, headline))
            pc_bot_cap = _esc(_resolve_caption(pc_bot, photo_captions_map, story[:92] or kicker))
            spreads_html.append(
                f"""
                <section class="spread" style="background:{paper};">
                  {_paper_grain_svg(f"pc_{idx}")}
                  <div class="half-page" style="background:{paper};padding:11mm;z-index:1;">
                    <div class="menu-card" style="border:2px solid {bg_dark};">
                      <div class="menu-inner" style="border:1px solid {accent};">
                        <div class="menu-kicker" style="color:{accent};">{kicker}</div>
                        <h2 class="menu-title" style="color:{bg_dark};">{headline}</h2>
                        <div class="menu-rule" style="background:{accent};"></div>
                        <div class="menu-list">{menu_rows}</div>
                        <div class="menu-note">“{quote or story}”</div>
                      </div>
                    </div>
                  </div>
                  <div class="spine"></div>
                  <div class="half-page" style="background:#EFE7DA;padding:10mm;display:flex;flex-direction:column;justify-content:space-between;">
                    <div class="postcard" style="transform:rotate(-2deg);">
                      <div class="pc-stamp" style="border:1.5px dashed {accent};color:{accent};">AIR MAIL<br/>{edition_stamp[:12]}</div>
                      <div class="pc-img-box">{_photo_tag(pc_top, "pc-img", pc_top_cap, secondary, "I", focal_points=focal_points_map)}</div>
                      <div class="pc-foot">{pc_top_cap}</div>
                    </div>
                    <div class="postcard" style="transform:rotate(2deg);">
                      <div class="pc-stamp" style="border:1.5px dashed {secondary};color:{secondary};">KEEPSAKE<br/>ARCHIVE</div>
                      <div class="pc-img-box">{_photo_tag(pc_bot, "pc-img", pc_bot_cap, accent, "II", focal_points=focal_points_map)}</div>
                      <div class="pc-foot">{pc_bot_cap}</div>
                    </div>
                  </div>
                </section>
                """
            )
        elif kind == "film_contact_sheet":
            film_slots: List[Optional[CollectionPhotoPayload]] = list(sp_photos[:4])
            while len(film_slots) < 4:
                film_slots.append(None)
            frames_html = "".join(
                f'<div class="film-frame">'
                f'<div class="film-num">{i + 1:02d}A</div>'
                f'<div class="film-img-wrap">{_photo_tag(p, "film-img", _resolve_caption(p, photo_captions_map, headline), bg_dark, f"0{i+1}", focal_points=focal_points_map)}</div>'
                f'<div class="film-cap">{_esc(_resolve_caption(p, photo_captions_map, kicker)[:28])}</div>'
                f'</div>'
                for i, p in enumerate(film_slots)
            )
            spreads_html.append(
                f"""
                <section class="spread" style="background:#171619;color:#FAF5EC;">
                  <div class="half-page" style="background:#171619;padding:11mm;display:flex;flex-direction:column;justify-content:space-between;">
                    <div class="film-sprockets">▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢</div>
                    <div class="film-grid">{frames_html}</div>
                    <div class="film-sprockets">▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢ ▢</div>
                  </div>
                  <div class="spine" style="background:#2A282D;"></div>
                  <div class="half-page" style="background:{paper};color:{ink};padding:14mm;display:flex;flex-direction:column;justify-content:space-between;position:relative;">
                    {_paper_grain_svg(f"film_{idx}")}
                    <div style="position:relative;z-index:1;">
                      <div class="ed-kicker" style="color:{accent};">{kicker}</div>
                      <h2 class="ed-headline" style="color:{bg_dark};">{headline}</h2>
                      <p class="ed-story" style="font-size:11pt;line-height:1.6;">{story}</p>
                    </div>
                    <blockquote class="ed-quote" style="border-left:3.5px solid {accent};color:{bg_dark};font-size:13pt;position:relative;z-index:1;">“{quote or headline}”</blockquote>
                    <div class="page-foot" style="position:relative;z-index:1;"><span>{_esc(req.collection_name.upper())}</span><span>CLOSING REEL</span></div>
                  </div>
                </section>
                """
            )
        else:
            # High-craft Editorial Collage Spread
            cards = "".join(
                f"""
                <figure class="ed-polaroid" style="transform:rotate({_polaroid_rotation(p.id if p else None, i)}deg);border:1px solid {ink};">
                  {_washi_tape_svg(accent if i % 2 == 0 else secondary, -3.2 if i % 2 == 0 else 2.8, "15mm")}
                  {_photo_tag(p, "ed-polaroid-img", _resolve_caption(p, photo_captions_map, headline), swatch_palette[i % len(swatch_palette)], f"0{i+1}", focal_points=focal_points_map)}
                  <figcaption>{_esc(_resolve_caption(p, photo_captions_map, kicker))}</figcaption>
                </figure>
                """
                for i, p in enumerate(sp_photos[:3])
            )
            if not cards:
                cards = "".join(
                    f'<div class="swatch-poster-card" style="background:{c};color:{get_readable_ink(c)};"><span>{_esc(it.get("title") if isinstance(it, dict) else it)}</span></div>'
                    for c, it in zip(swatch_palette[:4], items[:4] or [headline, kicker, quote])
                )
            bullets_html = "".join(
                f'<div class="ed-bullet"><span>0{i+1}</span><span>{_esc(it.get("title") if isinstance(it, dict) else it)}</span></div>'
                for i, it in enumerate(items[:4])
            )
            spreads_html.append(
                f"""
                <section class="spread" style="background:{paper};">
                  {_paper_grain_svg(f"ed_{idx}")}
                  <div class="half-page" style="background:{paper};padding:13mm;display:flex;flex-direction:column;justify-content:space-between;z-index:1;">
                    <div>
                      <div class="ed-kicker" style="color:{accent};">{kicker}</div>
                      <h2 class="ed-headline" style="color:{bg_dark};">{headline}</h2>
                      <p class="ed-story">{story}</p>
                      <blockquote class="ed-quote" style="border-left:3.5px solid {accent};color:{bg_dark};">“{quote or headline}”</blockquote>
                    </div>
                    <div class="ed-bullets">{bullets_html}</div>
                    <div class="page-foot"><span>{_esc(req.collection_name.upper())}</span><span>PAGE {idx * 2 + 2:02d}</span></div>
                  </div>
                  <div class="spine" style="z-index:1;"></div>
                  <div class="half-page" style="background:#F3ECE0;padding:11mm;display:flex;flex-direction:column;justify-content:space-between;z-index:1;">
                    <div class="ed-collage-wrap">{cards}</div>
                    <div class="ed-palette-strip">
                      {"".join(f'<span class="ed-dot" style="background:{c};"></span>' for c in swatch_palette[:6])}
                      <span class="ed-foot-tag">{edition_stamp}</span>
                    </div>
                  </div>
                </section>
                """
            )

    colophon_html = f"""
    <section class="colophon" style="background:{paper};color:{paper_ink};">
      {_paper_grain_svg("colophon")}
      <div class="colophon-inner" style="border:1px solid {paper_ink};z-index:1;">
        <div class="colophon-top">
          <div class="colophon-kicker" style="color:{accent};">COLOPHON &amp; ARCHIVE RECORD</div>
          <div class="colophon-rule" style="background:{accent};"></div>
          <h2 class="colophon-title" style="color:{paper_ink};">{_esc(req.collection_name)}</h2>
          <p class="colophon-sub">{edition_stamp}</p>
        </div>
        <div class="colophon-meta-grid">
          <div class="colophon-stat" style="border-top:1px solid {paper_ink};">
            <span class="colophon-label">MEMORIES</span>
            <span class="colophon-val">{len(req.memories)}</span>
          </div>
          <div class="colophon-stat" style="border-top:1px solid {paper_ink};">
            <span class="colophon-label">PHOTOGRAPHS</span>
            <span class="colophon-val">{len(req.photos)}</span>
          </div>
          <div class="colophon-stat wide" style="border-top:1px solid {paper_ink};">
            <span class="colophon-label">DATE SPAN</span>
            <span class="colophon-val">{_esc(date_span)}</span>
          </div>
        </div>
        <div class="colophon-bottom">
          <div class="colophon-palette">
            {"".join(f'<span class="ed-dot" style="background:{c};border:1px solid {paper_ink};"></span>' for c in [bg_dark, accent, secondary, pop_yellow, paper])}
          </div>
          <div class="colophon-foot">
            <span>Made with Tap a Day</span>
            <span>ISSUE {_esc(year_badge)}</span>
          </div>
        </div>
      </div>
    </section>
    """

    font_faces_css = _build_font_face_css()
    bleed_decl = " bleed: 3mm; marks: crop;" if req.print_bleed else ""
    folio_ink = get_readable_ink(paper)
    css_collection = _css_str(req.collection_name.upper())
    css_date_span = _css_str(date_span)

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  {font_faces_css}
  @page {{ size: 190mm 250mm; margin: 0;{bleed_decl} }}
  @page cover {{ size: 190mm 250mm; margin: 0;{bleed_decl} }}
  @page :first {{
    size: 190mm 250mm;
    margin: 0;{bleed_decl}
    @top-left {{ content: none; }}
    @top-right {{ content: none; }}
    @bottom-left {{ content: none; }}
    @bottom-right {{ content: none; }}
  }}
  @page spread {{
    size: 280mm 198mm;
    margin: 0 0 7mm 0;
    background: {paper};{bleed_decl}
  }}
  @page :left {{
    @bottom-left {{
      content: "{css_collection}";
      font-family: "Space Mono", "Courier New", monospace;
      font-size: 7pt;
      letter-spacing: 1.5px;
      color: {folio_ink};
      padding-left: 11mm;
      vertical-align: middle;
    }}
    @bottom-right {{
      content: "TAP A DAY ARCHIVE";
      font-family: "Space Mono", "Courier New", monospace;
      font-size: 6.8pt;
      letter-spacing: 1.4px;
      color: {folio_ink};
      padding-right: 11mm;
      vertical-align: middle;
    }}
  }}
  @page :right {{
    @bottom-left {{
      content: "{css_date_span}";
      font-family: "Space Mono", "Courier New", monospace;
      font-size: 7pt;
      letter-spacing: 1.2px;
      color: {folio_ink};
      padding-left: 11mm;
      vertical-align: middle;
    }}
    @bottom-right {{
      content: "PAGE " counter(page);
      font-family: "Space Mono", "Courier New", monospace;
      font-size: 7pt;
      letter-spacing: 1.5px;
      color: {folio_ink};
      padding-right: 11mm;
      vertical-align: middle;
    }}
  }}
  @page colophon {{
    size: 190mm 250mm;
    margin: 0;{bleed_decl}
    @top-left {{ content: none; }}
    @top-right {{ content: none; }}
    @bottom-left {{ content: none; }}
    @bottom-right {{ content: none; }}
  }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; padding: 0; font-family: "Lora", Georgia, serif; color: {ink}; }}

  .cover {{ page: cover; width: 190mm; height: 250mm; page-break-after: always; position: relative; overflow: hidden; background: {bg_dark}; }}
  .cover-scrim-top {{ position: absolute; left: 0; top: 0; width: 190mm; height: 95mm; background: linear-gradient(to bottom, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0) 100%); }}
  .cover-scrim-bottom {{ position: absolute; left: 0; bottom: 0; width: 190mm; height: 100mm; background: linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0) 100%); }}
  .cover-inner {{ position: relative; z-index: 2; width: 100%; height: 100%; padding: 14mm; display: flex; flex-direction: column; justify-content: space-between; color: #FFFDF7; }}
  .cover-edition-row {{ display: flex; justify-content: space-between; font-family: "Space Mono", "Courier New", monospace; font-size: 8.5pt; letter-spacing: 2px; border-bottom: 1.5px solid rgba(255,253,247,0.55); padding-bottom: 3mm; }}
  .cover-masthead {{ font-family: "Playfair Display", Georgia, serif; font-size: 38pt; font-weight: bold; line-height: 0.96; margin: 5mm 0 1mm 0; letter-spacing: 1px; text-align: center; }}
  .cover-masthead-sub {{ font-family: "Space Mono", "Courier New", monospace; font-size: 12pt; letter-spacing: 5.5px; text-align: right; color: {accent}; font-weight: bold; }}
  .cover-bottom-grid {{ display: flex; justify-content: space-between; align-items: flex-end; gap: 8mm; }}
  .cover-col {{ display: flex; flex-direction: column; gap: 4mm; max-width: 72mm; }}
  .cover-col.right {{ text-align: right; align-items: flex-end; }}
  .cover-callout {{ display: flex; flex-direction: column; border-left: 3px solid {accent}; padding-left: 3mm; }}
  .cover-callout.right {{ border-left: none; border-right: 3px solid {accent}; padding-left: 0; padding-right: 3mm; }}
  .callout-kicker {{ font-family: "Space Mono", "Courier New", monospace; font-size: 7.5pt; letter-spacing: 1.6px; color: {accent}; font-weight: bold; }}
  .callout-val {{ font-family: "Playfair Display", Georgia, serif; font-size: 13pt; font-weight: bold; line-height: 1.15; }}

  .spread {{ page: spread; width: 280mm; height: 191mm; page-break-after: always; position: relative; overflow: hidden; display: flex; }}
  .half-page {{ width: 139.5mm; height: 191mm; position: relative; overflow: hidden; }}
  .spine {{ width: 1mm; height: 191mm; background: linear-gradient(to right, rgba(0,0,0,0.14), rgba(0,0,0,0.03)); }}

  /* Quiet Feature ("Breather") */
  .quiet-quote-block {{ margin: auto 0; }}
  .quiet-rule {{ width: 18mm; height: 2.5px; margin-bottom: 6mm; }}
  .quiet-pull-quote {{ font-family: "Playfair Display", Georgia, serif; font-size: 23pt; font-weight: bold; line-height: 1.24; margin: 0 0 5mm 0; }}
  .quiet-story {{ font-family: "Lora", Georgia, serif; font-size: 10pt; line-height: 1.55; margin: 0; opacity: 0.85; }}
  .quiet-photo-card {{ width: 96mm; background: #FFFDF8; padding: 3.5mm 3.5mm 5.5mm 3.5mm; margin: 0; position: relative; box-shadow: 2px 3px 0 rgba(27,24,23,0.08); }}
  .quiet-photo-box {{ width: 100%; height: 122mm; overflow: hidden; }}
  .quiet-photo-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .quiet-photo-card figcaption {{ font-family: "Indie Flower", "Lora", cursive, serif; font-size: 10.5pt; text-align: center; margin-top: 3mm; color: #3D342E; line-height: 1.25; }}

  /* Colophon Back Cover */
  .colophon {{ page: colophon; width: 190mm; height: 250mm; position: relative; overflow: hidden; padding: 18mm; display: flex; }}
  .colophon-inner {{ width: 100%; height: 100%; padding: 14mm; position: relative; display: flex; flex-direction: column; justify-content: space-between; }}
  .colophon-kicker {{ font-family: "Space Mono", "Courier New", monospace; font-size: 8.5pt; letter-spacing: 2px; font-weight: bold; margin-bottom: 3mm; }}
  .colophon-rule {{ width: 22mm; height: 2px; margin-bottom: 7mm; }}
  .colophon-title {{ font-family: "Playfair Display", Georgia, serif; font-size: 28pt; font-weight: bold; line-height: 1.08; margin: 0 0 3mm 0; }}
  .colophon-sub {{ font-family: "Lora", Georgia, serif; font-style: italic; font-size: 11.5pt; margin: 0; opacity: 0.85; }}
  .colophon-meta-grid {{ display: flex; flex-wrap: wrap; gap: 6mm; margin: auto 0; }}
  .colophon-stat {{ width: 46%; padding-top: 3mm; display: flex; flex-direction: column; gap: 1.5mm; }}
  .colophon-stat.wide {{ width: 100%; }}
  .colophon-label {{ font-family: "Space Mono", "Courier New", monospace; font-size: 7.5pt; letter-spacing: 1.5px; opacity: 0.72; }}
  .colophon-val {{ font-family: "Playfair Display", Georgia, serif; font-size: 16pt; font-weight: bold; }}
  .colophon-bottom {{ display: flex; flex-direction: column; gap: 5mm; }}
  .colophon-palette {{ display: flex; gap: 3mm; align-items: center; }}
  .colophon-foot {{ display: flex; justify-content: space-between; font-family: "Space Mono", "Courier New", monospace; font-size: 8.5pt; letter-spacing: 1.2px; padding-top: 4mm; border-top: 1px solid rgba(27,24,23,0.22); }}

  /* Photo fallback */
  .photo-fallback {{ display: flex; align-items: center; justify-content: center; font-family: "Space Mono", "Courier New", monospace; font-size: 10.5pt; font-weight: bold; padding: 6mm; text-align: center; }}

  /* Daily Pixel */
  .px-top-title {{ font-family: "Space Mono", "Courier New", monospace; font-size: 17pt; font-weight: bold; letter-spacing: 1.2px; text-align: center; margin-bottom: 3mm; }}
  .px-win {{ border: 2px solid #222; background: #EFECE6; }}
  .px-winbar {{ display: flex; justify-content: space-between; padding: 1.8mm 3mm; font-family: "Space Mono", "Courier New", monospace; font-size: 8.5pt; font-weight: bold; border-bottom: 1.5px solid #222; }}
  .px-menubar {{ font-family: "Space Mono", "Courier New", monospace; font-size: 7.8pt; padding: 1.5mm 3mm; border-bottom: 1.5px solid #222; background: #FAF6EE; color: #1B1817; }}
  .px-body {{ display: flex; padding: 3mm; gap: 2.5mm; }}
  .px-toolbox {{ width: 10mm; display: flex; flex-direction: column; gap: 1.5mm; }}
  .px-tool {{ height: 7.5mm; border: 1.5px solid #222; background: #FFF; color: #1B1817; font-size: 9pt; display: flex; align-items: center; justify-content: center; font-family: "Space Mono", "Courier New", monospace; }}
  .px-tool.active {{ background: #F5E663; color: #1B1817; }}
  .px-canvas {{ flex: 1; display: flex; gap: 2.5mm; background: #FAF7F0; border: 1.5px solid #222; padding: 2mm; }}
  .px-hero-wrap {{ width: 38mm; height: 62mm; overflow: hidden; flex-shrink: 0; }}
  .px-hero-img {{ width: 100%; height: 100%; object-fit: cover; }}
  .px-mini-grid {{ flex: 1; display: flex; flex-wrap: wrap; gap: 2mm; align-content: flex-start; }}
  .px-thumb {{ width: 22mm; height: 29mm; border: 1px solid #333; overflow: hidden; }}
  .px-thumb-img {{ width: 100%; height: 100%; object-fit: cover; }}
  .px-palrow {{ display: flex; justify-content: space-between; align-items: center; padding: 2mm 3mm 3mm 3mm; border-top: 1.5px solid #222; }}
  .px-swatches {{ display: flex; gap: 1mm; }}
  .px-swatch {{ width: 5mm; height: 5mm; border: 1px solid #222; display: inline-block; }}
  .px-pixel-label {{ font-family: "Space Mono", "Courier New", monospace; font-size: 8pt; font-weight: bold; color: #1B1817; }}
  .px-caption {{ font-family: "Space Mono", "Courier New", monospace; font-size: 8pt; line-height: 1.4; margin-top: 3.5mm; }}
  .px-frame-card {{ width: 108mm; height: 66mm; padding: 3mm; margin: 3mm auto 0 auto; overflow: hidden; }}
  .px-frame-card.lower {{ width: 104mm; height: 58mm; margin-top: 4mm; }}
  .px-pop-img {{ width: 100%; height: 100%; object-fit: cover; }}
  .px-bottom-story {{ margin-top: 4mm; font-family: "Lora", Georgia, serif; font-size: 9.2pt; line-height: 1.38; background: #FFFDF7; color: #1B1817; padding: 3mm 4mm; border: 1.5px solid {ink}; }}

  /* Vinyl Tracks */
  .vinyl-title {{ font-family: "Playfair Display", Georgia, serif; font-size: 22pt; font-style: italic; font-weight: bold; text-align: center; margin-bottom: 3mm; }}
  .track-card {{ margin-top: 4mm; border-radius: 5mm; padding: 4mm 5mm; }}
  .track-row {{ display: flex; justify-content: space-between; align-items: center; font-family: "Space Mono", "Courier New", monospace; font-size: 8.2pt; padding: 1.6mm 0; border-bottom: 1px solid rgba(27,24,23,0.22); font-weight: bold; }}
  .track-num {{ width: 8mm; }}
  .track-name {{ flex: 1; }}
  .vinyl-right-head {{ font-family: "Playfair Display", Georgia, serif; font-size: 23pt; font-style: italic; font-weight: bold; line-height: 1.05; }}
  .vinyl-tag-pill {{ display: inline-block; font-family: "Space Mono", "Courier New", monospace; font-size: 8pt; letter-spacing: 1.2px; font-weight: bold; padding: 1.5mm 3.5mm; margin: 3mm 0 4mm 0; }}
  .vinyl-notes-panel {{ border-radius: 6mm; padding: 5.5mm; min-height: 118mm; display: flex; flex-direction: column; justify-content: space-between; gap: 3mm; }}
  .vinyl-story {{ font-family: "Lora", Georgia, serif; font-size: 10.2pt; line-height: 1.46; margin: 0; }}
  .vinyl-photo-wrap {{ width: 100%; height: 50mm; border: 3px solid #FFFDF7; border-radius: 3mm; overflow: hidden; }}
  .vinyl-photo-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .vinyl-quote-box {{ background: #FFFDF7; color: #1B1817; border-radius: 4mm; padding: 3.5mm 4.5mm; font-family: "Lora", Georgia, serif; font-style: italic; font-size: 10pt; font-weight: bold; }}

  /* Striped Letter */
  .stripe-kicker {{ font-family: "Space Mono", "Courier New", monospace; font-size: 8pt; letter-spacing: 1.8px; font-weight: bold; background: rgba(251,248,243,0.92); color: #1B1817; display: inline-block; padding: 1mm 3mm; }}
  .stripe-headline {{ font-family: "Playfair Display", Georgia, serif; font-size: 23pt; font-weight: bold; line-height: 1.05; margin: 3mm 0 6mm 0; background: rgba(251,248,243,0.92); padding: 2mm 3mm; display: inline-block; }}
  .locket-pair {{ display: flex; justify-content: space-around; align-items: center; margin: 4mm 0 6mm 0; }}
  .locket-frame {{ width: 52mm; height: 64mm; padding: 3mm; background: #E9EDF0; border: 3px solid #B5BFC7; border-radius: 26mm; overflow: hidden; }}
  .locket-frame.left {{ transform: rotate(-6deg); }}
  .locket-frame.right {{ transform: rotate(6deg); }}
  .locket-img {{ width: 100%; height: 100%; object-fit: cover; border-radius: 22mm; }}
  .stripe-quote-card {{ padding: 4mm; font-family: "Lora", Georgia, serif; font-size: 9.8pt; line-height: 1.44; text-align: center; font-style: italic; color: #1B1817; }}
  .letter-sheet {{ background: #FBF7EE; border: 1.5px solid #D8CFC2; padding: 6mm 7mm; min-height: 110mm; color: #1B1817; }}
  .letter-meta {{ display: flex; justify-content: space-between; font-family: "Space Mono", "Courier New", monospace; font-size: 7.5pt; border-bottom: 1px solid #C8BFB2; padding-bottom: 2mm; margin-bottom: 4mm; }}
  .letter-heading {{ font-family: "Indie Flower", "Lora", cursive, serif; font-size: 16pt; font-weight: bold; margin-bottom: 3mm; letter-spacing: 0.6px; text-align: center; }}
  .letter-body {{ font-family: "Lora", Georgia, serif; font-size: 9.8pt; line-height: 1.55; margin: 0 0 4mm 0; }}
  .letter-hearts {{ text-align: right; }}

  /* Editorial Collage */
  .ed-kicker {{ font-family: "Space Mono", "Courier New", monospace; font-size: 8pt; letter-spacing: 1.8px; font-weight: bold; margin-bottom: 2.5mm; }}
  .ed-headline {{ font-family: "Playfair Display", Georgia, serif; font-size: 23pt; font-weight: bold; line-height: 1.08; margin: 0 0 4mm 0; }}
  .ed-story {{ font-family: "Lora", Georgia, serif; font-size: 10.2pt; line-height: 1.55; margin: 0 0 5mm 0; }}
  .ed-quote {{ margin: 0; padding: 2mm 0 2mm 4mm; font-family: "Lora", Georgia, serif; font-size: 11.5pt; font-style: italic; line-height: 1.4; }}
  .ed-bullets {{ border-top: 1px solid #D8CFC2; padding-top: 3mm; }}
  .ed-bullet {{ display: flex; gap: 3mm; font-family: "Space Mono", "Courier New", monospace; font-size: 8pt; padding: 1.5mm 0; border-bottom: 1px dotted #C8BFB2; }}
  .page-foot {{ display: flex; justify-content: space-between; font-family: "Space Mono", "Courier New", monospace; font-size: 7.5pt; color: #6E6259; }}
  .ed-collage-wrap {{ display: flex; flex-wrap: wrap; gap: 5mm; justify-content: center; align-content: center; flex: 1; }}
  .ed-polaroid {{ width: 55mm; background: #FFFDF8; border: 1px solid {ink}; padding: 2.5mm 2.5mm 4.5mm 2.5mm; margin: 0; position: relative; box-shadow: 2px 3px 0 rgba(27,24,23,0.08); }}
  .washi-tape-svg {{ pointer-events: none; }}
  .ed-polaroid-img {{ width: 100%; height: 48mm; object-fit: cover; display: block; }}
  .ed-polaroid figcaption {{ font-family: "Indie Flower", "Lora", cursive, serif; font-size: 9.2pt; text-align: center; margin-top: 2mm; color: #3D342E; line-height: 1.2; }}
  .swatch-poster-card {{ width: 54mm; height: 68mm; padding: 5mm; display: flex; align-items: flex-end; font-family: "Space Mono", "Courier New", monospace; font-weight: bold; font-size: 10.5pt; }}
  .ed-palette-strip {{ display: flex; align-items: center; gap: 2.5mm; padding-top: 3mm; border-top: 1px solid #D8CFC2; }}
  .ed-dot {{ width: 5mm; height: 5mm; border-radius: 50%; display: inline-block; }}
  .ed-foot-tag {{ margin-left: auto; font-family: "Space Mono", "Courier New", monospace; font-size: 7.5pt; color: #6E6259; }}

  /* Milestone Timeline */
  .tl-headline {{ font-family: "Playfair Display", Georgia, serif; font-size: 20pt; font-weight: bold; line-height: 1.08; margin: 0 0 4mm 0; }}
  .tl-rail {{ border-left: 2px dashed {accent}; padding-left: 5mm; margin-left: 3mm; display: flex; flex-direction: column; gap: 3.5mm; }}
  .tl-node {{ position: relative; }}
  .tl-badge {{ position: absolute; left: -8.5mm; top: 3mm; width: 6.5mm; height: 6.5mm; border-radius: 50%; font-family: "Space Mono", "Courier New", monospace; font-size: 7.2pt; font-weight: bold; display: flex; align-items: center; justify-content: center; }}
  .tl-card {{ display: flex; gap: 3.5mm; align-items: center; background: #FFF; border: 1px solid #DFD5C7; padding: 2.5mm; }}
  .tl-photo {{ width: 24mm; height: 24mm; overflow: hidden; flex-shrink: 0; }}
  .tl-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .tl-meta {{ font-family: "Space Mono", "Courier New", monospace; font-size: 7.2pt; letter-spacing: 1px; font-weight: bold; margin-bottom: 1mm; }}
  .tl-title {{ font-family: "Lora", Georgia, serif; font-size: 10pt; font-weight: bold; line-height: 1.25; color: #1B1817; }}
  .tl-right-frame {{ width: 100%; height: 105mm; padding: 3mm; overflow: hidden; }}
  .tl-hero-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .tl-quote {{ margin: 0 0 3mm 0; padding-left: 4mm; font-family: "Lora", Georgia, serif; font-size: 12.5pt; font-style: italic; line-height: 1.38; }}
  .tl-story {{ font-family: "Lora", Georgia, serif; font-size: 9.8pt; line-height: 1.5; margin: 0; opacity: 0.92; }}

  /* Keepsake Menu & Postcards */
  .menu-card {{ height: 100%; padding: 2.5mm; background: #FFFDF8; color: #1B1817; }}
  .menu-inner {{ height: 100%; padding: 7mm; display: flex; flex-direction: column; justify-content: space-between; }}
  .menu-kicker {{ font-family: "Space Mono", "Courier New", monospace; font-size: 8pt; letter-spacing: 1.8px; font-weight: bold; text-align: center; }}
  .menu-title {{ font-family: "Playfair Display", Georgia, serif; font-size: 21pt; font-weight: bold; text-align: center; margin: 2mm 0; }}
  .menu-rule {{ width: 24mm; height: 2px; margin: 0 auto 4mm auto; }}
  .menu-list {{ flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 3.5mm; }}
  .menu-row {{ display: flex; align-items: baseline; font-family: "Lora", Georgia, serif; font-size: 10pt; border-bottom: 1px dotted #C8BFB2; padding-bottom: 1.8mm; }}
  .menu-item {{ font-weight: bold; }}
  .menu-dots {{ flex: 1; }}
  .menu-meta {{ font-family: "Space Mono", "Courier New", monospace; font-size: 8pt; color: #6E6259; }}
  .menu-note {{ font-family: "Lora", Georgia, serif; font-style: italic; font-size: 9.5pt; text-align: center; padding-top: 3mm; border-top: 1px solid #DDD3C5; }}
  .postcard {{ background: #FFFDF8; border: 1px solid #CFC5B6; padding: 3.5mm; position: relative; }}
  .pc-stamp {{ position: absolute; right: 4mm; top: 4mm; font-family: "Space Mono", "Courier New", monospace; font-size: 6.5pt; font-weight: bold; padding: 1.2mm 2mm; text-align: center; background: #FFFDF8; z-index: 2; }}
  .pc-img-box {{ width: 100%; height: 58mm; overflow: hidden; }}
  .pc-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .pc-foot {{ font-family: "Indie Flower", "Lora", cursive, serif; font-size: 9.8pt; margin-top: 2.5mm; color: #3D342E; }}

  /* Film Contact Sheet */
  .film-sprockets {{ font-family: "Space Mono", monospace; font-size: 10pt; letter-spacing: 5px; color: #8A8378; text-align: center; }}
  .film-grid {{ display: flex; flex-wrap: wrap; gap: 4mm; justify-content: space-between; margin: 4mm 0; }}
  .film-frame {{ width: 56mm; background: #232126; border: 1.5px solid #3C3842; padding: 2.5mm; }}
  .film-num {{ font-family: "Space Mono", "Courier New", monospace; font-size: 7.5pt; color: {accent}; margin-bottom: 1.5mm; }}
  .film-img-wrap {{ width: 100%; height: 56mm; overflow: hidden; }}
  .film-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .film-cap {{ font-family: "Space Mono", "Courier New", monospace; font-size: 7.2pt; color: #D8CFC2; margin-top: 1.8mm; }}
</style>
</head>
<body>
{cover_html}
{''.join(spreads_html)}
{colophon_html}
</body>
</html>"""
