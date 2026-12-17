import asyncio
import re
from typing import List, Tuple, AsyncGenerator
from openai import AsyncOpenAI
from loguru import logger
from app.core.config import settings
from app.schemas.query import Citation


SYSTEM_PROMPT = """You are a helpful and precise AI Knowledge Assistant.
Your task is to answer the user's question based strictly and accurately on the provided context retrieved from their personal knowledge inbox (saved notes and web articles).

Rules:
1. Base your answer ONLY on the provided context snippets.
2. If the provided context does not contain enough information to answer the question, clearly state: "I could not find sufficient information in your saved notes and articles to answer this question."
3. Keep the answer structured, concise, and direct. Format with clean markdown using double newlines between distinct sections, paragraphs, and list items for clear vertical spacing.
"""


async def _pace_text_chunks(text: str, delay_ms: int) -> AsyncGenerator[str, None]:
    """Splits text into word-preserving chunks and paces emissions for visible streaming."""
    pieces = re.findall(r"\s*\S+|\s+", text)
    delay_seconds = max(delay_ms, 0) / 1000.0
    for piece in pieces:
        yield piece
        if delay_seconds > 0:
            await asyncio.sleep(delay_seconds)


class RAGService:
    def __init__(self):
        self.api_key = settings.OPENROUTER_API_KEY
        self.base_url = settings.OPENROUTER_BASE_URL
        self.model = settings.CHAT_MODEL

    def _get_client(self) -> AsyncOpenAI:
        return AsyncOpenAI(
            base_url=self.base_url,
            api_key=self.api_key or "missing-key",
        )

    def format_context(self, citations: List[Citation]) -> str:
        if not citations:
            return "No relevant context found."

        context_parts = []
        for i, cit in enumerate(citations, 1):
            source_info = f"{cit.item_title} ({cit.source_type})"
            if cit.url:
                source_info += f" - {cit.url}"
            
            context_parts.append(
                f"--- [Snippet #{i}] Source: {source_info} (Similarity: {cit.similarity_score:.2f}) ---\n"
                f"{cit.snippet.strip()}\n"
            )

        return "\n".join(context_parts)

    async def generate_answer(self, question: str, citations: List[Citation]) -> Tuple[str, str]:
        """
        Non-streaming LLM answer generation.
        """
        if not citations:
            return (
                "No relevant items found in your knowledge inbox matching this question. "
                "Try saving some relevant notes or web URLs first!",
                "none",
            )

        if not self.api_key or self.api_key.startswith("your_openrouter"):
            logger.warning("OPENROUTER_API_KEY is unset; returning fallback synthesis.")
            top_source = citations[0]
            mock_ans = (
                f"**[Demo Mode - Configure OPENROUTER_API_KEY in .env for full LLM generation]**\n\n"
                f"Based on your saved item **'{top_source.item_title}'**:\n\n"
                f"> {top_source.snippet[:300]}...\n\n"
                f"*Retrieved {len(citations)} relevant chunk(s) from your inbox.*"
            )
            return mock_ans, "mock-mode"

        client = self._get_client()
        context_str = self.format_context(citations)

        user_message = (
            f"Context from Saved Knowledge Inbox:\n\n"
            f"{context_str}\n\n"
            f"User Question: {question}\n\n"
            f"Answer:"
        )

        logger.info(f"Generating answer with model {self.model} for question: '{question}'")
        
        try:
            response = await client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_message},
                ],
                temperature=0.2,
                max_tokens=2048,
            )
            answer = response.choices[0].message.content or ""
            return answer.strip(), self.model
        except Exception as e:
            logger.error(f"OpenRouter generation failed: {str(e)}")
            raise ValueError(f"OpenRouter LLM error: {str(e)}") from e

    async def generate_answer_stream(
        self, question: str, citations: List[Citation]
    ) -> AsyncGenerator[str, None]:
        """
        Streaming LLM generator yielding token delta chunks via OpenRouter.
        """
        if not citations:
            yield "No relevant items found in your knowledge inbox matching this question. Try saving some relevant notes or web URLs first!"
            return

        if not self.api_key or self.api_key.startswith("your_openrouter"):
            top_source = citations[0]
            demo_text = (
                f"**[Demo Mode - Configure OPENROUTER_API_KEY in .env for full LLM generation]**\n\n"
                f"Based on your saved item **'{top_source.item_title}'**:\n\n"
                f"> {top_source.snippet[:300]}...\n\n"
                f"*Retrieved {len(citations)} relevant chunk(s) from your inbox.*"
            )
            async for piece in _pace_text_chunks(demo_text, settings.STREAM_DELAY_MS):
                yield piece
            return

        client = self._get_client()
        context_str = self.format_context(citations)

        user_message = (
            f"Context from Saved Knowledge Inbox:\n\n"
            f"{context_str}\n\n"
            f"User Question: {question}\n\n"
            f"Answer:"
        )

        logger.info(f"Streaming answer with model {self.model} for question: '{question}'")
        
        try:
            stream = await client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_message},
                ],
                temperature=0.2,
                max_tokens=2048,
                stream=True,
            )
            emitted_any = False
            async for chunk in stream:
                if chunk.choices and len(chunk.choices) > 0:
                    delta = chunk.choices[0].delta.content or ""
                    if delta:
                        async for piece in _pace_text_chunks(delta, settings.STREAM_DELAY_MS):
                            emitted_any = True
                            yield piece
            if not emitted_any:
                yield "Unable to generate an answer from the model for this query. Please try again."
        except Exception as e:
            logger.error(f"OpenRouter stream error: {str(e)}")
            yield f"\n\n[Error generating response: {str(e)}]"


rag_service = RAGService()
