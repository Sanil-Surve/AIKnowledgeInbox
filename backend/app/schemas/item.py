from pydantic import BaseModel
from typing import Optional, List


class ItemResponse(BaseModel):
    id: str
    source_type: str
    title: str
    url: Optional[str] = None
    raw_content: str
    chunk_count: int
    created_at: str


class ItemListResponse(BaseModel):
    items: List[ItemResponse]
    total: int


class DeleteResponse(BaseModel):
    id: str
    message: str = "Item deleted successfully"
