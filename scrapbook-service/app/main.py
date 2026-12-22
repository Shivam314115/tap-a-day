from collections import defaultdict, deque
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
import importlib.util
import io
import logging
import os
import threading
import time
from typing import Deque, Dict, Optional

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.models import GenerateScrapbookRequest, RenderScrapbookRequest
from app.pipeline.art_director import (
    FrontierGenerationError,
    generate_bespoke_magazine_html,
    plan_bespoke_art_direction,
    render_bespoke_magazine_html,
)
from app.pipeline.pdf_renderer import render_html_to_pdf_bytes

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("scrapbook.main")

SERVICE_VERSION = "2.0.0"
DEFAULT_MAX_PAYLOAD_BYTES = 25 * 1024 * 1024  # 25 MB


class SlidingWindowRateLimiter:
    """Thread-safe in-memory per-IP / per-token sliding-window rate limiter."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)

    def clear(self) -> None:
        with self._lock:
            self._buckets.clear()

    def check(self, key: str, max_requests: int, window_sec: float) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_sec
        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                retry_after = max(1, int(window_sec - (now - bucket[0])) + 1)
                return False, retry_after
            bucket.append(now)
            return True, 0


rate_limiter = SlidingWindowRateLimiter()
render_executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="scrapbook-render")

class MaxPayloadSizeMiddleware:
    """Pure ASGI middleware enforcing a strict max request body size without buffering unbounded payloads."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        max_bytes = int(os.getenv("MAX_PAYLOAD_BYTES", str(DEFAULT_MAX_PAYLOAD_BYTES)))
        headers = {k.lower(): v for k, v in scope.get("headers", [])}
        if b"content-length" in headers:
            try:
                if int(headers[b"content-length"].decode("ascii")) > max_bytes:
                    resp = JSONResponse(
                        status_code=413,
                        content={"detail": f"Request payload exceeds {max_bytes // (1024 * 1024)} MB limit."},
                    )
                    await resp(scope, receive, send)
                    return
            except ValueError:
                resp = JSONResponse(status_code=400, content={"detail": "Invalid Content-Length header."})
                await resp(scope, receive, send)
                return

        if scope.get("method") not in ("POST", "PUT", "PATCH"):
            await self.app(scope, receive, send)
            return

        total = 0
        buffered_messages: list[Message] = []
        while True:
            message = await receive()
            if message["type"] == "http.request":
                chunk = message.get("body", b"")
                total += len(chunk)
                if total > max_bytes:
                    resp = JSONResponse(
                        status_code=413,
                        content={"detail": f"Request payload exceeds {max_bytes // (1024 * 1024)} MB limit."},
                    )
                    await resp(scope, receive, send)
                    return
                buffered_messages.append(message)
                if not message.get("more_body", False):
                    break
            elif message["type"] == "http.disconnect":
                buffered_messages.append(message)
                break

        msg_idx = 0

        async def replay_receive() -> Message:
            nonlocal msg_idx
            if msg_idx < len(buffered_messages):
                msg = buffered_messages[msg_idx]
                msg_idx += 1
                return msg
            return await receive()

        await self.app(scope, replay_receive, send)


app = FastAPI(
    title="Tap a Day — Bespoke Scrapbook Service",
    version=SERVICE_VERSION,
    description="Stateless FastAPI + Gemini + WeasyPrint pipeline for collection magazines.",
)
app.add_middleware(MaxPayloadSizeMiddleware)


def _check_dependency(module_name: str) -> bool:
    return importlib.util.find_spec(module_name) is not None


@app.get("/health")
def health():
    weasy_ready = _check_dependency("weasyprint")
    genai_ready = _check_dependency("google.genai")
    return {
        "status": "ok" if weasy_ready else "degraded",
        "version": SERVICE_VERSION,
        "frontier_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "model": os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
        "dependencies": {
            "weasyprint": weasy_ready,
            "google_genai": genai_ready,
            "in_memory_only": True,
        },
        "limits": {
            "max_payload_bytes": int(os.getenv("MAX_PAYLOAD_BYTES", str(DEFAULT_MAX_PAYLOAD_BYTES))),
            "rate_limit_max_requests": int(os.getenv("RATE_LIMIT_MAX_REQUESTS", "12")),
            "rate_limit_window_sec": int(os.getenv("RATE_LIMIT_WINDOW_SEC", "60")),
            "request_timeout_sec": int(os.getenv("REQUEST_TIMEOUT_SEC", "90")),
        },
    }


def _authorize_and_enforce_limits(
    request: Request,
    photo_count: int,
    authorization: Optional[str],
) -> None:
    provided_token = (authorization or "").replace("Bearer ", "").strip()
    expected_token = os.getenv("SCRAPBOOK_API_TOKEN", "").strip()
    if expected_token and provided_token != expected_token:
        raise HTTPException(status_code=401, detail="Invalid or missing service token.")

    forwarded_for = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    client_host = forwarded_for or (request.client.host if request.client else "unknown")
    rate_key = f"tok:{provided_token[:16]}" if provided_token else f"ip:{client_host}"
    max_requests = int(os.getenv("RATE_LIMIT_MAX_REQUESTS", "12"))
    window_sec = float(os.getenv("RATE_LIMIT_WINDOW_SEC", "60"))
    allowed, retry_after = rate_limiter.check(rate_key, max_requests, window_sec)
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded. Please wait before generating another magazine.",
            headers={"Retry-After": str(retry_after)},
        )

    max_photos = int(os.getenv("MAX_PHOTOS", "24"))
    if photo_count > max_photos:
        raise HTTPException(
            status_code=413,
            detail=f"Too many photos ({photo_count}). Max allowed is {max_photos}.",
        )


def _pdf_streaming_response(
    pdf_bytes: bytes,
    collection_name: str,
    engine_used: str,
) -> StreamingResponse:
    safe_slug = (
        "".join(c if c.isalnum() or c in "-_" else "_" for c in collection_name)[:40]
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


def _render_pipeline(payload: GenerateScrapbookRequest) -> tuple[bytes, str, int]:
    hydrated_html, engine_used = generate_bespoke_magazine_html(payload)
    pdf_bytes = render_html_to_pdf_bytes(hydrated_html)
    return pdf_bytes, engine_used, len(hydrated_html)


def _render_draft_pipeline(payload: RenderScrapbookRequest) -> tuple[bytes, int]:
    hydrated_html = render_bespoke_magazine_html(payload, payload.art_direction)
    pdf_bytes = render_html_to_pdf_bytes(hydrated_html)
    return pdf_bytes, len(hydrated_html)


@app.post("/v1/scrapbook/plan")
def plan_scrapbook(
    request: Request,
    payload: GenerateScrapbookRequest,
    authorization: Optional[str] = Header(default=None),
):
    _authorize_and_enforce_limits(request, len(payload.photos), authorization)
    timeout_sec = float(os.getenv("REQUEST_TIMEOUT_SEC", "90"))
    future = render_executor.submit(plan_bespoke_art_direction, payload)
    try:
        art, engine_used = future.result(timeout=timeout_sec)
    except FuturesTimeoutError as exc:
        future.cancel()
        raise HTTPException(
            status_code=504,
            detail=f"Art direction planning timed out after {int(timeout_sec)}s. Please try again.",
        ) from exc
    except FrontierGenerationError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Art direction plan failed")
        raise HTTPException(status_code=500, detail=f"Art direction plan failed: {exc}") from exc

    logger.info(
        "Planned magazine art direction for collection=%r memories=%d photos=%d engine=%s",
        payload.collection_name,
        len(payload.memories),
        len(payload.photos),
        engine_used,
    )
    return JSONResponse(
        content={"engine": engine_used, "art_direction": art},
        headers={"X-Scrapbook-Engine": engine_used},
    )


@app.post("/v1/scrapbook/render")
def render_scrapbook(
    request: Request,
    payload: RenderScrapbookRequest,
    authorization: Optional[str] = Header(default=None),
):
    _authorize_and_enforce_limits(request, len(payload.photos), authorization)
    timeout_sec = float(os.getenv("REQUEST_TIMEOUT_SEC", "90"))
    future = render_executor.submit(_render_draft_pipeline, payload)
    try:
        pdf_bytes, html_len = future.result(timeout=timeout_sec)
    except FuturesTimeoutError as exc:
        future.cancel()
        raise HTTPException(
            status_code=504,
            detail=f"Magazine render timed out after {int(timeout_sec)}s. Please try again.",
        ) from exc
    except Exception as exc:
        logger.exception("WeasyPrint PDF render from draft failed")
        raise HTTPException(status_code=500, detail=f"PDF render failed: {exc}") from exc

    logger.info(
        "Rendered magazine PDF from draft for collection=%r photos=%d html_bytes=%d pdf_bytes=%d",
        payload.collection_name,
        len(payload.photos),
        html_len,
        len(pdf_bytes),
    )
    return _pdf_streaming_response(pdf_bytes, payload.collection_name, "edited-draft")


@app.post("/v1/scrapbook/generate")
def generate_scrapbook(
    request: Request,
    payload: GenerateScrapbookRequest,
    authorization: Optional[str] = Header(default=None),
):
    _authorize_and_enforce_limits(request, len(payload.photos), authorization)
    timeout_sec = float(os.getenv("REQUEST_TIMEOUT_SEC", "90"))
    future = render_executor.submit(_render_pipeline, payload)
    try:
        pdf_bytes, engine_used, html_len = future.result(timeout=timeout_sec)
    except FuturesTimeoutError as exc:
        future.cancel()
        raise HTTPException(
            status_code=504,
            detail=f"Magazine generation timed out after {int(timeout_sec)}s. Please try again.",
        ) from exc
    except FrontierGenerationError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("WeasyPrint PDF render failed")
        raise HTTPException(status_code=500, detail=f"PDF render failed: {exc}") from exc

    logger.info(
        "Generated magazine PDF for collection=%r memories=%d photos=%d engine=%s html_bytes=%d pdf_bytes=%d",
        payload.collection_name,
        len(payload.memories),
        len(payload.photos),
        engine_used,
        html_len,
        len(pdf_bytes),
    )
    return _pdf_streaming_response(pdf_bytes, payload.collection_name, engine_used)
