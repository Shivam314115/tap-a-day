import io
import logging
import os
from typing import Optional
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse

from app.models import GenerateScrapbookRequest
from app.pipeline.art_director import (
    FrontierGenerationError,
    generate_bespoke_magazine_html,
)
from app.pipeline.pdf_renderer import render_html_to_pdf_bytes

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("scrapbook.main")

app = FastAPI(
    title="Tap a Day — Bespoke Scrapbook Service",
    version="1.1.0",
    description="Stateless FastAPI + Gemini + WeasyPrint pipeline for collection magazines.",
)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "frontier_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "model": os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
    }


@app.post("/v1/scrapbook/generate")
def generate_scrapbook(
    payload: GenerateScrapbookRequest,
    authorization: Optional[str] = Header(default=None),
):
    expected_token = os.getenv("SCRAPBOOK_API_TOKEN", "").strip()
    if expected_token:
        provided = (authorization or "").replace("Bearer ", "").strip()
        if provided != expected_token:
            raise HTTPException(status_code=401, detail="Invalid or missing service token.")

    max_photos = int(os.getenv("MAX_PHOTOS", "24"))
    if len(payload.photos) > max_photos:
        raise HTTPException(
            status_code=413,
            detail=f"Too many photos ({len(payload.photos)}). Max allowed is {max_photos}.",
        )

    try:
        hydrated_html, engine_used = generate_bespoke_magazine_html(payload)
    except FrontierGenerationError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    logger.info(
        "Generated magazine HTML for collection=%r memories=%d photos=%d engine=%s html_bytes=%d",
        payload.collection_name,
        len(payload.memories),
        len(payload.photos),
        engine_used,
        len(hydrated_html),
    )

    try:
        pdf_bytes = render_html_to_pdf_bytes(hydrated_html)
    except Exception as exc:
        logger.exception("WeasyPrint PDF render failed")
        raise HTTPException(status_code=500, detail=f"PDF render failed: {exc}") from exc

    safe_slug = (
        "".join(c if c.isalnum() or c in "-_" else "_" for c in payload.collection_name)[:40]
        or "scrapbook"
    )
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_slug}_magazine.pdf"',
            "X-Scrapbook-Engine": engine_used,
        },
    )
