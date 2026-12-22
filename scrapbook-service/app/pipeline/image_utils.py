import base64
import io
from typing import Tuple

from PIL import Image, ImageOps

from app.models import CollectionPhotoPayload, PhotoOrientation


def infer_photo_orientation(photo: CollectionPhotoPayload) -> PhotoOrientation:
    """
    Determine a photo's orientation from explicit metadata, dimensions, or Pillow inspection.
    Defaults to 'square' if dimensions cannot be inspected.
    """
    if photo.orientation in ("portrait", "landscape", "square"):
        return photo.orientation

    width = photo.width
    height = photo.height

    if not width or not height:
        try:
            raw_bytes = base64.b64decode(photo.base64_data)
            with Image.open(io.BytesIO(raw_bytes)) as img:
                transposed = ImageOps.exif_transpose(img)
                width, height = transposed.size
        except Exception:
            return "square"

    if not width or not height:
        return "square"

    ratio = width / float(height)
    if ratio > 1.08:
        return "landscape"
    if ratio < 0.92:
        return "portrait"
    return "square"


def downscale_image_for_vision(
    raw_bytes: bytes,
    mime_type: str = "image/jpeg",
    max_dim: int = 512,
    quality: int = 75,
) -> Tuple[bytes, str]:
    """
    Downscale an in-memory image buffer to at most `max_dim` px on its longest side
    for fast Gemini Vision inspection while leaving originals untouched for PDF output.
    """
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            oriented = ImageOps.exif_transpose(img)
            if oriented.mode in ("RGBA", "LA", "P"):
                rgba = oriented.convert("RGBA")
                bg = Image.new("RGBA", rgba.size, (255, 253, 247, 255))
                composed = Image.alpha_composite(bg, rgba).convert("RGB")
            elif oriented.mode != "RGB":
                composed = oriented.convert("RGB")
            else:
                composed = oriented.copy()

            if max(composed.size) > max_dim:
                composed.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

            out = io.BytesIO()
            composed.save(out, format="JPEG", quality=quality, optimize=True)
            return out.getvalue(), "image/jpeg"
    except Exception:
        return raw_bytes, mime_type
