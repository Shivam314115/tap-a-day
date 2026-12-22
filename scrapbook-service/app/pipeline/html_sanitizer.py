import re
from typing import Dict
from app.models import CollectionPhotoPayload

_SCRIPT_OR_FRAME_RE = re.compile(
    r"<\s*(script|iframe|object|embed|link|meta|foreignobject)[^>]*>.*?</\s*\1\s*>|<\s*(script|iframe|object|embed|link|meta|foreignobject)[^>]*/?>",
    re.IGNORECASE | re.DOTALL,
)
_EVENT_HANDLER_RE = re.compile(r"\son[a-z]+\s*=\s*(['\"]).*?\1", re.IGNORECASE | re.DOTALL)
_EXTERNAL_URL_RE = re.compile(r"url\(\s*['\"]?https?://[^)'\"]+['\"]?\s*\)", re.IGNORECASE)
_EXTERNAL_SRC_RE = re.compile(
    r"(src|href|xlink:href)\s*=\s*(['\"])(?:https?://|javascript:|vbscript:)[^'\"]*\2",
    re.IGNORECASE,
)


def sanitize_and_hydrate_html(
    raw_html: str,
    photos_by_id: Dict[str, CollectionPhotoPayload],
) -> str:
    """
    Strips any active scripts, event handlers, dangerous URI schemes, or external network URLs
    from LLM-generated HTML while permitting safe inline SVG primitives (`svg`, `rect`, `path`,
    `filter`, `feTurbulence`, `g`), and replaces `photo://<id>` references with inline
    `data:<mime>;base64,...` URIs so WeasyPrint runs 100% self-contained.
    """
    cleaned = _SCRIPT_OR_FRAME_RE.sub("", raw_html)
    cleaned = _EVENT_HANDLER_RE.sub("", cleaned)
    cleaned = _EXTERNAL_URL_RE.sub("none", cleaned)
    cleaned = _EXTERNAL_SRC_RE.sub(r'\1=""', cleaned)

    for photo_id, photo in photos_by_id.items():
        data_uri = f"data:{photo.mime_type};base64,{photo.base64_data}"
        cleaned = cleaned.replace(f"photo://{photo_id}", data_uri)

    return cleaned
