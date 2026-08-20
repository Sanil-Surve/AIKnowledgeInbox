import tiktoken
from typing import List, Dict, Any
from loguru import logger
from app.core.config import settings

# Initialize tiktoken encoder
try:
    _encoder = tiktoken.get_encoding("cl100k_base")
except Exception:
    _encoder = None


def count_tokens(text: str) -> int:
    """Accurately counts tokens using tiktoken (fallback to word count heuristic)."""
    if _encoder:
        try:
            return len(_encoder.encode(text))
        except Exception:
            pass
    # Fallback heuristic: ~0.75 tokens per word
    return int(len(text.split()) * 1.3) + 1


def chunk_text(
    text: str,
    chunk_size: int = None,
    chunk_overlap: int = None,
) -> List[Dict[str, Any]]:
    """
    Splits text into chunks using an intentional paragraph- and sentence-aware
    sliding window strategy with token-accurate boundaries.
    """
    if chunk_size is None:
        chunk_size = settings.CHUNK_SIZE
    if chunk_overlap is None:
        chunk_overlap = settings.CHUNK_OVERLAP

    text = text.strip()
    if not text:
        return []

    # If the text is already smaller than the chunk size, return as a single chunk
    total_tokens = count_tokens(text)
    if total_tokens <= chunk_size:
        return [
            {
                "chunk_index": 0,
                "content": text,
                "token_count": total_tokens,
            }
        ]

    # Split into paragraphs
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    
    # Sub-split paragraphs into sentences if needed
    atomic_units: List[str] = []
    for p in paragraphs:
        if count_tokens(p) > chunk_size:
            import re
            sentences = re.split(r"(?<=[.!?])\s+", p)
            for s in sentences:
                s = s.strip()
                if not s:
                    continue
                if count_tokens(s) > chunk_size:
                    words = s.split()
                    temp_word_chunk = []
                    for w in words:
                        temp_word_chunk.append(w)
                        if count_tokens(" ".join(temp_word_chunk)) >= chunk_size:
                            atomic_units.append(" ".join(temp_word_chunk))
                            temp_word_chunk = []
                    if temp_word_chunk:
                        atomic_units.append(" ".join(temp_word_chunk))
                else:
                    atomic_units.append(s)
        else:
            atomic_units.append(p)

    chunks = []
    current_chunk_units: List[str] = []
    current_token_count = 0
    chunk_index = 0

    for unit in atomic_units:
        unit_tokens = count_tokens(unit)

        if current_token_count + unit_tokens > chunk_size and current_chunk_units:
            # Finalize current chunk
            chunk_text_str = "\n\n".join(current_chunk_units) if "\n\n" in "\n\n".join(current_chunk_units) else " ".join(current_chunk_units)
            chunks.append({
                "chunk_index": chunk_index,
                "content": chunk_text_str,
                "token_count": count_tokens(chunk_text_str),
            })
            chunk_index += 1

            # Build overlap window
            overlap_units = []
            overlap_count = 0
            for prev_unit in reversed(current_chunk_units):
                prev_tokens = count_tokens(prev_unit)
                if overlap_count + prev_tokens <= chunk_overlap:
                    overlap_units.insert(0, prev_unit)
                    overlap_count += prev_tokens
                else:
                    break
            
            current_chunk_units = list(overlap_units)
            current_token_count = overlap_count

        current_chunk_units.append(unit)
        current_token_count += unit_tokens

    # Append remaining units
    if current_chunk_units:
        chunk_text_str = "\n\n".join(current_chunk_units) if "\n\n" in "\n\n".join(current_chunk_units) else " ".join(current_chunk_units)
        chunks.append({
            "chunk_index": chunk_index,
            "content": chunk_text_str,
            "token_count": count_tokens(chunk_text_str),
        })

    logger.info(f"Chunked document of {total_tokens} tokens into {len(chunks)} chunks (size={chunk_size}, overlap={chunk_overlap})")
    return chunks
