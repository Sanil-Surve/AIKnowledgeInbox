import numpy as np
from typing import List, Union
from openai import AsyncOpenAI
from loguru import logger
from app.core.config import settings


class EmbeddingService:
    def __init__(self):
        self.api_key = settings.OPENROUTER_API_KEY
        self.base_url = settings.OPENROUTER_BASE_URL
        self.model = settings.EMBEDDING_MODEL

    def _get_client(self) -> AsyncOpenAI:
        if not self.api_key or self.api_key == "your_openrouter_api_key_here":
            logger.warning("OPENROUTER_API_KEY is not configured. Real API calls will fail.")
        return AsyncOpenAI(
            base_url=self.base_url,
            api_key=self.api_key or "missing-key",
        )

    async def get_embeddings(self, texts: Union[str, List[str]]) -> List[np.ndarray]:
        """
        Generates embedding vectors for a single string or a list of strings
        via OpenRouter's embeddings API endpoint.
        Returns a list of float32 NumPy arrays.
        """
        if isinstance(texts, str):
            texts = [texts]

        if not texts:
            return []

        # Sanitize texts: replace empty or whitespace strings
        sanitized = [t.strip() if t.strip() else " " for t in texts]

        # Check for placeholder key: provide mock deterministic vector for local test if key not set
        if not self.api_key or self.api_key.startswith("your_openrouter"):
            logger.warning("Using mock deterministic embedding because OPENROUTER_API_KEY is unset.")
            return [self._mock_embedding(t) for t in sanitized]

        client = self._get_client()
        logger.info(f"Generating embeddings for {len(sanitized)} text(s) using model: {self.model}")
        
        try:
            batch_size = 32
            all_embeddings = []
            
            for i in range(0, len(sanitized), batch_size):
                batch = sanitized[i : i + batch_size]
                response = await client.embeddings.create(
                    model=self.model,
                    input=batch,
                )
                for item in response.data:
                    vec = np.array(item.embedding, dtype=np.float32)
                    norm = np.linalg.norm(vec)
                    if norm > 0:
                        vec = vec / norm
                    all_embeddings.append(vec)

            return all_embeddings
        except Exception as e:
            logger.error(f"Failed to generate embeddings via OpenRouter: {str(e)}")
            raise ValueError(f"OpenRouter embedding error: {str(e)}") from e

    def _mock_embedding(self, text: str, dim: int = 1536) -> np.ndarray:
        """Deterministic pseudo-embedding for testing when no API key is provided."""
        import hashlib
        h = hashlib.sha256(text.encode("utf-8")).digest()
        seed = int.from_bytes(h[:4], "big")
        rng = np.random.RandomState(seed)
        vec = rng.randn(dim).astype(np.float32)
        norm = np.linalg.norm(vec)
        return vec / norm if norm > 0 else vec


embedding_service = EmbeddingService()
