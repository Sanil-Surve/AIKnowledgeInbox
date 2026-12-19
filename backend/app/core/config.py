from typing import List, Union
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
import json
import os


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # API Keys & Endpoints
    OPENROUTER_API_KEY: str = ""
    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"

    # Models
    EMBEDDING_MODEL: str = "openai/text-embedding-3-small"
    CHAT_MODEL: str = "meta-llama/llama-3.3-70b-instruct:free"

    # Chunking
    CHUNK_SIZE: int = 400  # approximate tokens
    CHUNK_OVERLAP: int = 80

    # Storage
    DATABASE_PATH: str = "knowledge_inbox.db"

    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    STREAM_DELAY_MS: int = 25
    CORS_ORIGINS: Union[List[str], str] = ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"]
    CORS_ORIGIN_REGEX: str = r"https://.*\.vercel\.app"

    # Admin Authentication
    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = "KnowledgeAdmin@2026"
    ADMIN_AUTH_SECRET: str = ""
    ADMIN_TOKEN_TTL_HOURS: int = 24

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",")]
        elif isinstance(v, str) and v.startswith("["):
            try:
                return json.loads(v)
            except Exception:
                return [v]
        elif isinstance(v, (list, tuple)):
            return list(v)
        return ["*"]


settings = Settings()
