from typing import List, Optional
from pydantic import BaseModel, Field


class CollectionPhotoPayload(BaseModel):
    id: str = Field(..., min_length=1, max_length=128)
    memory_id: str = Field(..., min_length=1, max_length=128)
    caption: Optional[str] = Field(default=None, max_length=300)
    dominant_color: Optional[str] = Field(default=None, max_length=24)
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
    memories: List[CollectionMemoryPayload] = Field(..., min_length=1, max_length=30)
    photos: List[CollectionPhotoPayload] = Field(default_factory=list, max_length=24)
