import io
import os
from typing import Optional
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse

from app.models import GenerateScrapbookRequest
from app.pipeline.art_director import generate_bespoke_magazine_html
from app.pipeline.pdf_renderer import render_html_to_pdf_bytes

app = FastAPI(
    title="Tap a Day — Bespoke Scrapbook Service",
    version="1.0.0",
    description="Stateless FastAPI + Gemini 2.5 Flash + WeasyPrint pipeline for collection magazines.",
)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "frontier_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "model": os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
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

    hydrated_html, engine_used = generate_bespoke_magazine_html(payload)
    pdf_bytes = render_html_to_pdf_bytes(hydrated_html)

    safe_slug = "".join(c if c.isalnum() or c in "-_" else "_" for c in payload.collection_name)[:40] or "scrapbook"
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_slug}_magazine.pdf"',
            "X-Scrapbook-Engine": engine_used,
        },
    )
