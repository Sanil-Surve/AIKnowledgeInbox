from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional


class Citation(BaseModel):
    chunk_id: str
    item_id: str
    item_title: str
    source_type: str
    url: Optional[str] = None
    chunk_index: int
    snippet: str
    similarity_score: float


class QueryRequest(BaseModel):
    question: str = Field(..., min_length=2, description="The user's query question")
    top_k: int = Field(default=4, ge=1, le=20, description="Number of relevant chunks to retrieve")
    min_similarity: float = Field(default=0.0, ge=0.0, le=1.0, description="Minimum cosine similarity threshold")


class QueryResponse(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    question: str
    answer: str
    citations: List[Citation]
    retrieval_count: int
    model_used: str
    execution_time_ms: float
