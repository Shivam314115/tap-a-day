import html
from typing import Any, Dict, List

from app.models import CollectionPhotoPayload, GenerateScrapbookRequest


def _esc(val: Any) -> str:
    return html.escape(str(val or ""))


def _safe_hex(color: Any, fallback: str) -> str:
    s = str(color or "").strip()
    if len(s) in (4, 7) and s.startswith("#") and all(
        c in "0123456789abcdefABCDEF" for c in s[1:]
    ):
        return s
    return fallback


def _photo_tag(
    photo: CollectionPhotoPayload | None,
    css_class: str = "",
    alt: str = "Memory photo",
    fallback_bg: str = "#E8DFD3",
    fallback_label: str = "",
) -> str:
    if photo is not None:
        return f'<img class="{_esc(css_class)}" src="photo://{_esc(photo.id)}" alt="{_esc(alt)}" />'
    return (
        f'<div class="{_esc(css_class)} photo-fallback" style="background:{_safe_hex(fallback_bg, "#E8DFD3")};">'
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


def _vinyl_disc_svg(photos: List[CollectionPhotoPayload], accent: str) -> str:
    thumbs = ""
    slots = [(52, 40), (145, 38), (185, 118), (140, 188), (50, 178)]
    for i, (x, y) in enumerate(slots):
        if i < len(photos):
            p = photos[i]
            thumbs += (
                f'<div style="position:absolute;left:{x}px;top:{y}px;width:54px;height:54px;'
                f'border:3px solid #FFFDF7;background:#1A1A1A;overflow:hidden;">'
                f'<img src="photo://{_esc(p.id)}" style="width:100%;height:100%;object-fit:cover;" /></div>'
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


def compose_magazine_html(req: GenerateScrapbookRequest, art: Dict[str, Any]) -> str:
    """
    Renders a bespoke, high-craft multi-spread editorial print magazine from
    Gemini's structured Art Direction JSON + user photos/notes.
    """
    photos_by_id = {p.id: p for p in req.photos}
    all_photos = list(req.photos)

    def pick_photos(ids: List[str], offset: int, count: int) -> List[CollectionPhotoPayload]:
        chosen: List[CollectionPhotoPayload] = []
        for pid in ids or []:
            if pid in photos_by_id and photos_by_id[pid] not in chosen:
                chosen.append(photos_by_id[pid])
        if all_photos:
            idx = offset % len(all_photos)
            while len(chosen) < count and len(chosen) < len(all_photos):
                cand = all_photos[idx % len(all_photos)]
                if cand not in chosen:
                    chosen.append(cand)
                idx += 1
        return chosen[:count]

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

    cover_photo = pick_photos(
        [cover_cfg.get("hero_photo_id", "")], 0, 1
    )[0] if all_photos else None

    if cover_photo:
        cover_bg_layer = f'<img src="photo://{_esc(cover_photo.id)}" style="position:absolute;left:0;top:0;width:190mm;height:250mm;object-fit:cover;" />'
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

    spreads_cfg = art.get("spreads") or []
    spreads_html: List[str] = []

    for idx, sp in enumerate(spreads_cfg[:6]):
        kind = str(sp.get("kind") or "editorial_collage").lower()
        headline = _esc(sp.get("headline") or req.collection_name)
        kicker = _esc(sp.get("kicker") or f"CHAPTER {idx + 1:02d}")
        story = _esc(sp.get("story") or "")
        quote = _esc(sp.get("pull_quote") or "")
        items = sp.get("list_items") or []
        sp_photos = pick_photos(sp.get("photo_ids") or [], idx * 2 + 1, 6)
        swatch_palette = [
            _safe_hex(c, accent)
            for c in (sp.get("palette_swatches") or [bg_dark, accent, secondary, pop_yellow, "#E8A0BF", "#9BB8CD"])
        ]

        if kind == "daily_pixel":
            swatches_html = "".join(
                f'<span class="px-swatch" style="background:{c};"></span>'
                for c in swatch_palette[:8]
            )
            grid_imgs = "".join(
                f'<div class="px-thumb">{_photo_tag(p, "px-thumb-img", p.caption or headline, swatch_palette[i % len(swatch_palette)], str(i+1))}</div>'
                for i, p in enumerate((sp_photos[1:5] or sp_photos[:4]))
            )
            hero_left = _photo_tag(
                sp_photos[0] if sp_photos else None,
                "px-hero-img",
                headline,
                accent,
                kicker,
            )
            right_top = _photo_tag(
                sp_photos[1] if len(sp_photos) > 1 else (sp_photos[0] if sp_photos else None),
                "px-pop-img",
                headline,
                secondary,
                "FRAME 02",
            )
            right_bottom = _photo_tag(
                sp_photos[2] if len(sp_photos) > 2 else None,
                "px-pop-img",
                headline,
                pop_yellow,
                quote[:60],
            )
            spreads_html.append(
                f"""
                <section class="spread" style="background:{paper};">
                  <div class="half-page" style="background:{paper};padding:10mm;">
                    <div class="px-top-title">{headline}</div>
                    <div class="px-win">
                      <div class="px-winbar" style="background:#9AB23B;">
                        <span>untitled - Paint</span>
                        <span class="px-winbtns">[ _ ] [ x ]</span>
                      </div>
                      <div class="px-menubar">File &nbsp; Edit &nbsp; View &nbsp; Image &nbsp; Help</div>
                      <div class="px-body">
                        <div class="px-toolbox">
                          <div class="px-tool active">★</div>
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
                    <p class="px-caption">"{quote or story}"</p>
                  </div>
                  <div class="spine"></div>
                  <div class="half-page" style="background:{pop_yellow};padding:10mm;">
                    {_star_svg(accent, "26", "position:absolute;top:7mm;right:8mm;")}
                    {_star_svg(secondary, "20", "position:absolute;bottom:10mm;left:8mm;")}
                    <div class="px-frame-card" style="background:#C2E812;border:5px solid {accent};">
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
            rows_html = "".join(
                f'<div class="track-row"><span class="track-num">{i + 1:02d}</span>'
                f'<span class="track-name">{_esc(it.get("title") or it)}</span>'
                f'<span class="track-meta">{_esc(it.get("meta") if isinstance(it, dict) else "")}</span></div>'
                for i, it in enumerate(items[:5])
            )
            if not rows_html:
                rows_html = (
                    f'<div class="track-row"><span class="track-num">01</span><span class="track-name">{headline}</span><span class="track-meta">{kicker}</span></div>'
                    f'<div class="track-row"><span class="track-num">02</span><span class="track-name">{quote or story[:48]}</span><span class="track-meta">ARCHIVE</span></div>'
                )
            right_vinyl_photo = (
                sp_photos[2]
                if len(sp_photos) > 2
                else (sp_photos[0] if sp_photos else None)
            )
            spreads_html.append(
                f"""
                <section class="spread" style="background:{pop_yellow};">
                  <div class="half-page" style="background:{pop_yellow};padding:11mm;">
                    {_star_svg("#91B8F2", "28", "position:absolute;top:9mm;left:10mm;")}
                    <div class="vinyl-title" style="color:{bg_dark};">{headline}</div>
                    {_vinyl_disc_svg(sp_photos, accent)}
                    <div class="track-card" style="background:#F7A8C4;">
                      {rows_html}
                    </div>
                  </div>
                  <div class="spine"></div>
                  <div class="half-page" style="background:{pop_yellow};padding:11mm;">
                    {_star_svg(accent, "24", "position:absolute;top:10mm;right:12mm;")}
                    <div class="vinyl-right-head" style="color:{bg_dark};">{kicker}</div>
                    <div class="vinyl-tag-pill" style="background:{accent};color:#FFFFFF;">{edition_stamp}</div>
                    <div class="vinyl-notes-panel" style="background:{accent};color:#FFFFFF;">
                      <p class="vinyl-story">{story}</p>
                      <div class="vinyl-photo-wrap">{_photo_tag(right_vinyl_photo, "vinyl-photo-img", headline, "#F7A8C4", headline)}</div>
                      <div class="vinyl-quote-box">“{quote or headline}”</div>
                    </div>
                  </div>
                </section>
                """
            )
        elif kind == "striped_letter":
            p_left = sp_photos[0] if sp_photos else None
            p_right = sp_photos[1] if len(sp_photos) > 1 else p_left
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
                      <div class="locket-frame left">{_photo_tag(p_left, "locket-img", headline, "#E8DFD3", "I")}</div>
                      <div class="locket-frame right">{_photo_tag(p_right, "locket-img", headline, "#E8DFD3", "II")}</div>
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
            milestone_cards = ""
            for i, it in enumerate((items or [{"title": headline, "meta": kicker}])[:4]):
                m_photo = sp_photos[i] if i < len(sp_photos) else (sp_photos[0] if sp_photos else None)
                m_title = _esc(it.get("title") if isinstance(it, dict) else it)
                m_meta = _esc(it.get("meta") if isinstance(it, dict) else kicker)
                milestone_cards += f"""
                <div class="tl-node">
                  <div class="tl-badge" style="background:{accent};">0{i + 1}</div>
                  <div class="tl-card">
                    <div class="tl-photo">{_photo_tag(m_photo, "tl-img", m_title, secondary, f"YR 0{i+1}")}</div>
                    <div class="tl-text">
                      <div class="tl-meta" style="color:{accent};">{m_meta}</div>
                      <div class="tl-title">{m_title}</div>
                    </div>
                  </div>
                </div>
                """
            hero_tl = _photo_tag(
                sp_photos[-1] if sp_photos else None,
                "tl-hero-img",
                headline,
                secondary,
                headline,
            )
            spreads_html.append(
                f"""
                <section class="spread" style="background:{paper};">
                  <div class="half-page" style="background:{paper};padding:11mm;display:flex;flex-direction:column;justify-content:space-between;">
                    <div>
                      <div class="ed-kicker" style="color:{accent};">{kicker}</div>
                      <h2 class="tl-headline" style="color:{bg_dark};">{headline}</h2>
                      <div class="tl-rail">{milestone_cards}</div>
                    </div>
                    <div class="page-foot"><span>{_esc(req.collection_name.upper())}</span><span>TIMELINE</span></div>
                  </div>
                  <div class="spine"></div>
                  <div class="half-page" style="background:{bg_dark};color:#FFFDF7;padding:12mm;display:flex;flex-direction:column;justify-content:space-between;">
                    <div class="tl-right-frame" style="border:2px solid {accent};">{hero_tl}</div>
                    <div>
                      <blockquote class="tl-quote" style="border-left:3px solid {accent};">“{quote or headline}”</blockquote>
                      <p class="tl-story">{story}</p>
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
            pc_top = sp_photos[0] if sp_photos else None
            pc_bot = sp_photos[1] if len(sp_photos) > 1 else pc_top
            spreads_html.append(
                f"""
                <section class="spread" style="background:{paper};">
                  <div class="half-page" style="background:{paper};padding:11mm;">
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
                      <div class="pc-img-box">{_photo_tag(pc_top, "pc-img", headline, secondary, "I")}</div>
                      <div class="pc-foot">{_esc(pc_top.caption if pc_top and pc_top.caption else headline)}</div>
                    </div>
                    <div class="postcard" style="transform:rotate(2deg);">
                      <div class="pc-stamp" style="border:1.5px dashed {secondary};color:{secondary};">KEEPSAKE<br/>ARCHIVE</div>
                      <div class="pc-img-box">{_photo_tag(pc_bot, "pc-img", headline, accent, "II")}</div>
                      <div class="pc-foot">{story[:92]}</div>
                    </div>
                  </div>
                </section>
                """
            )
        elif kind == "film_contact_sheet":
            frames_html = "".join(
                f'<div class="film-frame">'
                f'<div class="film-num">{i + 1:02d}A</div>'
                f'<div class="film-img-wrap">{_photo_tag(p, "film-img", p.caption or headline, bg_dark, f"0{i+1}")}</div>'
                f'<div class="film-cap">{_esc((p.caption or kicker)[:26])}</div>'
                f'</div>'
                for i, p in enumerate((sp_photos[:4] or [None, None, None, None]))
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
                  <div class="half-page" style="background:{paper};color:{ink};padding:14mm;display:flex;flex-direction:column;justify-content:space-between;">
                    <div>
                      <div class="ed-kicker" style="color:{accent};">{kicker}</div>
                      <h2 class="ed-headline" style="color:{bg_dark};">{headline}</h2>
                      <p class="ed-story" style="font-size:11pt;line-height:1.6;">{story}</p>
                    </div>
                    <blockquote class="ed-quote" style="border-left:3.5px solid {accent};color:{bg_dark};font-size:13pt;">“{quote or headline}”</blockquote>
                    <div class="page-foot"><span>{_esc(req.collection_name.upper())}</span><span>CLOSING REEL</span></div>
                  </div>
                </section>
                """
            )
        else:
            # High-craft Editorial Collage Spread
            cards = "".join(
                f"""
                <figure class="ed-polaroid" style="transform:rotate({(-4 if i % 2 == 0 else 3)}deg);">
                  <div class="washi-tape" style="background:{accent if i % 2 == 0 else secondary};"></div>
                  {_photo_tag(p, "ed-polaroid-img", p.caption or headline, swatch_palette[i % len(swatch_palette)], f"0{i+1}")}
                  <figcaption>{_esc(p.caption or kicker)}</figcaption>
                </figure>
                """
                for i, p in enumerate(sp_photos[:3])
            )
            if not cards:
                cards = "".join(
                    f'<div class="swatch-poster-card" style="background:{c};"><span>{_esc(it.get("title") if isinstance(it, dict) else it)}</span></div>'
                    for c, it in zip(swatch_palette[:4], items[:4] or [headline, kicker, quote])
                )
            bullets_html = "".join(
                f'<div class="ed-bullet"><span>0{i+1}</span><span>{_esc(it.get("title") if isinstance(it, dict) else it)}</span></div>'
                for i, it in enumerate(items[:4])
            )
            spreads_html.append(
                f"""
                <section class="spread" style="background:{paper};">
                  <div class="half-page" style="background:{paper};padding:13mm;display:flex;flex-direction:column;justify-content:space-between;">
                    <div>
                      <div class="ed-kicker" style="color:{accent};">{kicker}</div>
                      <h2 class="ed-headline" style="color:{bg_dark};">{headline}</h2>
                      <p class="ed-story">{story}</p>
                      <blockquote class="ed-quote" style="border-left:3.5px solid {accent};color:{bg_dark};">“{quote or headline}”</blockquote>
                    </div>
                    <div class="ed-bullets">{bullets_html}</div>
                    <div class="page-foot"><span>{_esc(req.collection_name.upper())}</span><span>PAGE {idx * 2 + 2:02d}</span></div>
                  </div>
                  <div class="spine"></div>
                  <div class="half-page" style="background:#F3ECE0;padding:11mm;display:flex;flex-direction:column;justify-content:space-between;">
                    <div class="ed-collage-wrap">{cards}</div>
                    <div class="ed-palette-strip">
                      {"".join(f'<span class="ed-dot" style="background:{c};"></span>' for c in swatch_palette[:6])}
                      <span class="ed-foot-tag">{edition_stamp}</span>
                    </div>
                  </div>
                </section>
                """
            )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  @page cover {{ size: 190mm 250mm; margin: 0; }}
  @page spread {{ size: 280mm 198mm; margin: 0; }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; padding: 0; font-family: Georgia, "Liberation Serif", serif; color: {ink}; }}

  .cover {{ page: cover; width: 190mm; height: 250mm; page-break-after: always; position: relative; overflow: hidden; background: {bg_dark}; }}
  .cover-scrim-top {{ position: absolute; left: 0; top: 0; width: 190mm; height: 95mm; background: linear-gradient(to bottom, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0) 100%); }}
  .cover-scrim-bottom {{ position: absolute; left: 0; bottom: 0; width: 190mm; height: 100mm; background: linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0) 100%); }}
  .cover-inner {{ position: relative; z-index: 2; width: 100%; height: 100%; padding: 14mm; display: flex; flex-direction: column; justify-content: space-between; color: #FFFFFF; }}
  .cover-edition-row {{ display: flex; justify-content: space-between; font-family: sans-serif; font-size: 9pt; letter-spacing: 2.2px; border-bottom: 1.5px solid rgba(255,255,255,0.55); padding-bottom: 3mm; }}
  .cover-masthead {{ font-size: 38pt; line-height: 0.96; margin: 5mm 0 1mm 0; letter-spacing: 1px; text-align: center; }}
  .cover-masthead-sub {{ font-family: sans-serif; font-size: 13pt; letter-spacing: 6px; text-align: right; color: {accent}; font-weight: bold; }}
  .cover-bottom-grid {{ display: flex; justify-content: space-between; align-items: flex-end; gap: 8mm; }}
  .cover-col {{ display: flex; flex-direction: column; gap: 4mm; max-width: 72mm; }}
  .cover-col.right {{ text-align: right; align-items: flex-end; }}
  .cover-callout {{ display: flex; flex-direction: column; border-left: 3px solid {accent}; padding-left: 3mm; }}
  .cover-callout.right {{ border-left: none; border-right: 3px solid {accent}; padding-left: 0; padding-right: 3mm; }}
  .callout-kicker {{ font-family: sans-serif; font-size: 7.5pt; letter-spacing: 1.8px; color: {accent}; font-weight: bold; }}
  .callout-val {{ font-size: 13pt; font-weight: bold; line-height: 1.15; }}

  .spread {{ page: spread; width: 280mm; height: 198mm; page-break-after: always; position: relative; overflow: hidden; display: flex; }}
  .half-page {{ width: 139.5mm; height: 198mm; position: relative; overflow: hidden; }}
  .spine {{ width: 1mm; height: 198mm; background: linear-gradient(to right, rgba(0,0,0,0.14), rgba(0,0,0,0.03)); }}

  /* Photo fallback */
  .photo-fallback {{ display: flex; align-items: center; justify-content: center; color: #FFFFFF; font-family: sans-serif; font-size: 11pt; font-weight: bold; padding: 6mm; text-align: center; }}

  /* Daily Pixel */
  .px-top-title {{ font-family: "Courier New", monospace; font-size: 18pt; font-weight: bold; letter-spacing: 1.5px; text-align: center; margin-bottom: 3mm; }}
  .px-win {{ border: 2px solid #222; background: #EFECE6; }}
  .px-winbar {{ display: flex; justify-content: space-between; padding: 1.8mm 3mm; font-family: "Courier New", monospace; font-size: 9pt; font-weight: bold; color: #111; border-bottom: 1.5px solid #222; }}
  .px-menubar {{ font-family: "Courier New", monospace; font-size: 8pt; padding: 1.5mm 3mm; border-bottom: 1.5px solid #222; background: #FAF6EE; }}
  .px-body {{ display: flex; padding: 3mm; gap: 2.5mm; }}
  .px-toolbox {{ width: 10mm; display: flex; flex-direction: column; gap: 1.5mm; }}
  .px-tool {{ height: 7.5mm; border: 1.5px solid #222; background: #FFF; font-size: 9pt; display: flex; align-items: center; justify-content: center; font-family: sans-serif; }}
  .px-tool.active {{ background: #F5E663; }}
  .px-canvas {{ flex: 1; display: flex; gap: 2.5mm; background: #FAF7F0; border: 1.5px solid #222; padding: 2mm; }}
  .px-hero-wrap {{ width: 42mm; height: 68mm; overflow: hidden; }}
  .px-hero-img {{ width: 100%; height: 100%; object-fit: cover; }}
  .px-mini-grid {{ flex: 1; display: flex; flex-wrap: wrap; gap: 2mm; align-content: flex-start; }}
  .px-thumb {{ width: 25mm; height: 32mm; border: 1px solid #333; overflow: hidden; }}
  .px-thumb-img {{ width: 100%; height: 100%; object-fit: cover; }}
  .px-palrow {{ display: flex; justify-content: space-between; align-items: center; padding: 2mm 3mm 3mm 3mm; border-top: 1.5px solid #222; }}
  .px-swatches {{ display: flex; gap: 1mm; }}
  .px-swatch {{ width: 5mm; height: 5mm; border: 1px solid #222; display: inline-block; }}
  .px-pixel-label {{ font-family: "Courier New", monospace; font-size: 8.5pt; font-weight: bold; }}
  .px-caption {{ font-family: "Courier New", monospace; font-size: 8.2pt; line-height: 1.38; margin-top: 3.5mm; }}
  .px-frame-card {{ width: 108mm; height: 72mm; padding: 3mm; margin: 4mm auto 0 auto; overflow: hidden; }}
  .px-frame-card.lower {{ width: 104mm; height: 64mm; margin-top: 5mm; }}
  .px-pop-img {{ width: 100%; height: 100%; object-fit: cover; }}
  .px-bottom-story {{ margin-top: 5mm; font-family: sans-serif; font-size: 9.5pt; line-height: 1.4; background: #FFFDF7; padding: 3.5mm 4mm; border: 1.5px solid {ink}; }}

  /* Vinyl Tracks */
  .vinyl-title {{ font-size: 22pt; font-style: italic; font-weight: bold; text-align: center; margin-bottom: 3mm; }}
  .track-card {{ margin-top: 4mm; border-radius: 5mm; padding: 4mm 5mm; }}
  .track-row {{ display: flex; justify-content: space-between; align-items: center; font-family: sans-serif; font-size: 8.8pt; padding: 1.6mm 0; border-bottom: 1px solid rgba(255,255,255,0.45); color: #541434; font-weight: bold; }}
  .track-num {{ width: 8mm; }}
  .track-name {{ flex: 1; }}
  .vinyl-right-head {{ font-size: 23pt; font-style: italic; font-weight: bold; line-height: 1.05; }}
  .vinyl-tag-pill {{ display: inline-block; font-family: sans-serif; font-size: 8.5pt; letter-spacing: 1.4px; font-weight: bold; padding: 1.5mm 3.5mm; margin: 3mm 0 5mm 0; }}
  .vinyl-notes-panel {{ border-radius: 6mm; padding: 6mm; min-height: 126mm; display: flex; flex-direction: column; justify-content: space-between; gap: 3.5mm; }}
  .vinyl-story {{ font-size: 10.5pt; line-height: 1.45; margin: 0; }}
  .vinyl-photo-wrap {{ width: 100%; height: 54mm; border: 3px solid #FFFDF7; border-radius: 3mm; overflow: hidden; }}
  .vinyl-photo-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .vinyl-quote-box {{ background: #FFFDF7; color: {ink}; border-radius: 4mm; padding: 3.5mm 4.5mm; font-style: italic; font-size: 10pt; font-weight: bold; }}

  /* Striped Letter */
  .stripe-kicker {{ font-family: sans-serif; font-size: 8.5pt; letter-spacing: 2px; font-weight: bold; background: rgba(251,248,243,0.9); display: inline-block; padding: 1mm 3mm; }}
  .stripe-headline {{ font-size: 23pt; font-weight: bold; line-height: 1.05; margin: 3mm 0 6mm 0; background: rgba(251,248,243,0.9); padding: 2mm 3mm; display: inline-block; }}
  .locket-pair {{ display: flex; justify-content: space-around; align-items: center; margin: 4mm 0 6mm 0; }}
  .locket-frame {{ width: 52mm; height: 64mm; padding: 3mm; background: #E9EDF0; border: 3px solid #B5BFC7; border-radius: 26mm; overflow: hidden; }}
  .locket-frame.left {{ transform: rotate(-6deg); }}
  .locket-frame.right {{ transform: rotate(6deg); }}
  .locket-img {{ width: 100%; height: 100%; object-fit: cover; border-radius: 22mm; }}
  .stripe-quote-card {{ padding: 4mm; font-size: 9.8pt; line-height: 1.42; text-align: center; font-style: italic; }}
  .letter-sheet {{ background: #FBF7EE; border: 1.5px solid #D8CFC2; padding: 6mm 7mm; min-height: 120mm; }}
  .letter-meta {{ display: flex; justify-content: space-between; font-family: "Courier New", monospace; font-size: 7.5pt; border-bottom: 1px solid #C8BFB2; padding-bottom: 2mm; margin-bottom: 4mm; }}
  .letter-heading {{ font-size: 14pt; font-weight: bold; margin-bottom: 3mm; letter-spacing: 0.8px; text-align: center; }}
  .letter-body {{ font-size: 9.8pt; line-height: 1.52; margin: 0 0 4mm 0; }}
  .letter-hearts {{ text-align: right; }}

  /* Editorial Collage */
  .ed-kicker {{ font-family: sans-serif; font-size: 8.5pt; letter-spacing: 2px; font-weight: bold; margin-bottom: 2.5mm; }}
  .ed-headline {{ font-size: 23pt; line-height: 1.08; margin: 0 0 4mm 0; }}
  .ed-story {{ font-size: 10.2pt; line-height: 1.52; margin: 0 0 5mm 0; }}
  .ed-quote {{ margin: 0; padding: 2mm 0 2mm 4mm; font-size: 11.5pt; font-style: italic; line-height: 1.38; }}
  .ed-bullets {{ border-top: 1px solid #D8CFC2; padding-top: 3mm; }}
  .ed-bullet {{ display: flex; gap: 3mm; font-family: "Courier New", monospace; font-size: 8.5pt; padding: 1.5mm 0; border-bottom: 1px dotted #C8BFB2; }}
  .page-foot {{ display: flex; justify-content: space-between; font-family: "Courier New", monospace; font-size: 7.8pt; color: #6E6259; }}
  .ed-collage-wrap {{ display: flex; flex-wrap: wrap; gap: 5mm; justify-content: center; align-content: center; flex: 1; }}
  .ed-polaroid {{ width: 55mm; background: #FFF; border: 1px solid #DDD3C5; padding: 2.5mm 2.5mm 4.5mm 2.5mm; margin: 0; position: relative; }}
  .washi-tape {{ position: absolute; top: -2.5mm; left: 16mm; width: 22mm; height: 5mm; opacity: 0.72; }}
  .ed-polaroid-img {{ width: 100%; height: 48mm; object-fit: cover; display: block; }}
  .ed-polaroid figcaption {{ font-family: "Courier New", monospace; font-size: 7.5pt; text-align: center; margin-top: 2mm; color: #4A4039; }}
  .swatch-poster-card {{ width: 54mm; height: 68mm; padding: 5mm; display: flex; align-items: flex-end; color: #FFF; font-family: sans-serif; font-weight: bold; font-size: 11pt; }}
  .ed-palette-strip {{ display: flex; align-items: center; gap: 2.5mm; padding-top: 3mm; border-top: 1px solid #D8CFC2; }}
  .ed-dot {{ width: 5mm; height: 5mm; border-radius: 50%; display: inline-block; }}
  .ed-foot-tag {{ margin-left: auto; font-family: "Courier New", monospace; font-size: 7.8pt; color: #6E6259; }}

  /* Milestone Timeline */
  .tl-headline {{ font-size: 20pt; line-height: 1.08; margin: 0 0 4mm 0; }}
  .tl-rail {{ border-left: 2px dashed {accent}; padding-left: 5mm; margin-left: 3mm; display: flex; flex-direction: column; gap: 3.5mm; }}
  .tl-node {{ position: relative; }}
  .tl-badge {{ position: absolute; left: -8.5mm; top: 3mm; width: 6.5mm; height: 6.5mm; border-radius: 50%; color: #FFF; font-family: sans-serif; font-size: 7.5pt; font-weight: bold; display: flex; align-items: center; justify-content: center; }}
  .tl-card {{ display: flex; gap: 3.5mm; align-items: center; background: #FFF; border: 1px solid #DFD5C7; padding: 2.5mm; }}
  .tl-photo {{ width: 24mm; height: 24mm; overflow: hidden; flex-shrink: 0; }}
  .tl-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .tl-meta {{ font-family: sans-serif; font-size: 7.5pt; letter-spacing: 1.2px; font-weight: bold; margin-bottom: 1mm; }}
  .tl-title {{ font-size: 10pt; font-weight: bold; line-height: 1.25; }}
  .tl-right-frame {{ width: 100%; height: 105mm; padding: 3mm; overflow: hidden; }}
  .tl-hero-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .tl-quote {{ margin: 0 0 3mm 0; padding-left: 4mm; font-size: 12.5pt; font-style: italic; line-height: 1.35; color: #FFFDF7; }}
  .tl-story {{ font-size: 9.8pt; line-height: 1.48; margin: 0; color: rgba(255,253,247,0.88); }}

  /* Keepsake Menu & Postcards */
  .menu-card {{ height: 100%; padding: 2.5mm; background: #FFFDF8; }}
  .menu-inner {{ height: 100%; padding: 7mm; display: flex; flex-direction: column; justify-content: space-between; }}
  .menu-kicker {{ font-family: sans-serif; font-size: 8.5pt; letter-spacing: 2px; font-weight: bold; text-align: center; }}
  .menu-title {{ font-size: 21pt; text-align: center; margin: 2mm 0; }}
  .menu-rule {{ width: 24mm; height: 2px; margin: 0 auto 4mm auto; }}
  .menu-list {{ flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 3.5mm; }}
  .menu-row {{ display: flex; align-items: baseline; font-size: 10pt; border-bottom: 1px dotted #C8BFB2; padding-bottom: 1.8mm; }}
  .menu-item {{ font-weight: bold; }}
  .menu-dots {{ flex: 1; }}
  .menu-meta {{ font-family: "Courier New", monospace; font-size: 8.5pt; color: #6E6259; }}
  .menu-note {{ font-style: italic; font-size: 9.5pt; text-align: center; padding-top: 3mm; border-top: 1px solid #DDD3C5; }}
  .postcard {{ background: #FFFDF8; border: 1px solid #CFC5B6; padding: 3.5mm; position: relative; }}
  .pc-stamp {{ position: absolute; right: 4mm; top: 4mm; font-family: "Courier New", monospace; font-size: 6.5pt; font-weight: bold; padding: 1.2mm 2mm; text-align: center; background: #FFFDF8; z-index: 2; }}
  .pc-img-box {{ width: 100%; height: 64mm; overflow: hidden; }}
  .pc-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .pc-foot {{ font-family: "Courier New", monospace; font-size: 8pt; margin-top: 2.5mm; color: #4A4039; }}

  /* Film Contact Sheet */
  .film-sprockets {{ font-family: monospace; font-size: 10pt; letter-spacing: 5px; color: #8A8378; text-align: center; }}
  .film-grid {{ display: flex; flex-wrap: wrap; gap: 4mm; justify-content: space-between; margin: 4mm 0; }}
  .film-frame {{ width: 56mm; background: #232126; border: 1.5px solid #3C3842; padding: 2.5mm; }}
  .film-num {{ font-family: "Courier New", monospace; font-size: 7.5pt; color: {accent}; margin-bottom: 1.5mm; }}
  .film-img-wrap {{ width: 100%; height: 56mm; overflow: hidden; }}
  .film-img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .film-cap {{ font-family: "Courier New", monospace; font-size: 7.5pt; color: #D8CFC2; margin-top: 1.8mm; }}
</style>
</head>
<body>
{cover_html}
{''.join(spreads_html)}
</body>
</html>"""
