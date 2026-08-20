from pydantic import BaseModel, Field, HttpUrl, model_validator
from typing import Optional, Literal


class IngestRequest(BaseModel):
    source_type: Literal["note", "url"] = Field(
        ..., 
        description="Type of content being ingested: 'note' or 'url'"
    )
    content: Optional[str] = Field(
        None, 
        description="Plain text content (required if source_type is 'note')"
    )
    url: Optional[str] = Field(
        None, 
        description="Web URL to scrape and ingest (required if source_type is 'url')"
    )
    title: Optional[str] = Field(
        None, 
        description="Optional custom title for the note or URL"
    )

    @model_validator(mode="after")
    def validate_content_or_url(self):
        if self.source_type == "note":
            if not self.content or not self.content.strip():
                raise ValueError("Content is required when source_type is 'note'.")
        elif self.source_type == "url":
            if not self.url or not self.url.strip():
                raise ValueError("URL is required when source_type is 'url'.")
            if not (self.url.startswith("http://") or self.url.startswith("https://")):
                raise ValueError("URL must start with http:// or https://")
        return self


class IngestResponse(BaseModel):
    id: str
    source_type: str
    title: str
    url: Optional[str] = None
    chunks_created: int
    created_at: str
    message: str = "Content ingested and indexed successfully"
