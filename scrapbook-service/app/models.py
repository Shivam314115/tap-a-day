from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

PhotoOrientation = Literal["portrait", "landscape", "square"]
FocalPoint = Literal["top", "center", "bottom", "left", "right"]


class CollectionPhotoPayload(BaseModel):
    id: str = Field(..., min_length=1, max_length=128)
    memory_id: str = Field(..., min_length=1, max_length=128)
    caption: Optional[str] = Field(default=None, max_length=300)
    dominant_color: Optional[str] = Field(default=None, max_length=24)
    width: Optional[int] = Field(default=None, ge=1, le=20000)
    height: Optional[int] = Field(default=None, ge=1, le=20000)
    orientation: Optional[PhotoOrientation] = Field(default=None)
    focal_point: Optional[FocalPoint] = Field(default=None)
    mime_type: str = Field(default="image/jpeg", max_length=64)
    base64_data: str = Field(..., min_length=8)


class CollectionMemoryPayload(BaseModel):
    id: str = Field(..., min_length=1, max_length=128)
    date: str = Field(..., min_length=4, max_length=32)
    title: Optional[str] = Field(default=None, max_length=160)
    mood: Optional[str] = Field(default=None, max_length=48)
    place_name: Optional[str] = Field(default=None, max_length=120)
    tags: List[str] = Field(default_factory=list, max_length=16)
    notes: List[str] = Field(default_factory=list, max_length=20)
    is_highlight: bool = False


class GenerateScrapbookRequest(BaseModel):
    collection_id: str = Field(..., min_length=1, max_length=128)
    collection_name: str = Field(..., min_length=1, max_length=120)
    edition_subtitle: Optional[str] = Field(default=None, max_length=160)
    style_hint: Optional[str] = Field(default=None, max_length=240)
    dominant_swatches: List[str] = Field(default_factory=list, max_length=5)
    print_bleed: bool = Field(default=False)
    memories: List[CollectionMemoryPayload] = Field(..., min_length=1, max_length=30)
    photos: List[CollectionPhotoPayload] = Field(default_factory=list, max_length=24)


class RenderScrapbookRequest(BaseModel):
    collection_id: str = Field(..., min_length=1, max_length=128)
    collection_name: str = Field(..., min_length=1, max_length=120)
    edition_subtitle: Optional[str] = Field(default=None, max_length=160)
    style_hint: Optional[str] = Field(default=None, max_length=240)
    dominant_swatches: List[str] = Field(default_factory=list, max_length=5)
    print_bleed: bool = Field(default=False)
    memories: List[CollectionMemoryPayload] = Field(default_factory=list, max_length=30)
    photos: List[CollectionPhotoPayload] = Field(default_factory=list, max_length=24)
    art_direction: Dict[str, Any] = Field(..., description="Structured Art Direction JSON from /v1/scrapbook/plan")
