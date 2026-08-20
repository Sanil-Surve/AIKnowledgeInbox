import numpy as np
import aiosqlite
from typing import List, Dict, Any
from loguru import logger
from app.schemas.query import Citation


class VectorStore:
    def __init__(self):
        pass

    async def insert_chunks(
        self,
        db: aiosqlite.Connection,
        item_id: str,
        chunks: List[Dict[str, Any]],
        embeddings: List[np.ndarray],
        created_at: str,
    ) -> int:
        """
        Inserts chunks and their binary float32 embeddings into the database.
        """
        import uuid
        inserted_count = 0
        
        for chunk, emb in zip(chunks, embeddings):
            chunk_id = str(uuid.uuid4())
            emb_bytes = emb.astype(np.float32).tobytes()
            
            await db.execute(
                """
                INSERT INTO chunks (id, item_id, chunk_index, content, token_count, embedding, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    chunk_id,
                    item_id,
                    chunk["chunk_index"],
                    chunk["content"],
                    chunk["token_count"],
                    emb_bytes,
                    created_at,
                ),
            )
            inserted_count += 1

        logger.info(f"Inserted {inserted_count} chunk vectors for item {item_id}")
        return inserted_count

    async def similarity_search(
        self,
        db: aiosqlite.Connection,
        query_embedding: np.ndarray,
        top_k: int = 4,
        min_similarity: float = 0.0,
    ) -> List[Citation]:
        """
        Performs vector similarity search against all stored chunks using cosine similarity in NumPy.
        """
        cursor = await db.execute(
            """
            SELECT 
                c.id as chunk_id,
                c.item_id,
                c.chunk_index,
                c.content,
                c.embedding,
                i.title as item_title,
                i.source_type,
                i.url
            FROM chunks c
            JOIN items i ON c.item_id = i.id
            """
        )
        rows = await cursor.fetchall()
        if not rows:
            logger.info("No chunks found in database for similarity search.")
            return []

        chunk_metadata = []
        vectors = []
        
        for row in rows:
            chunk_bytes = row["embedding"]
            emb = np.frombuffer(chunk_bytes, dtype=np.float32)
            vectors.append(emb)
            chunk_metadata.append({
                "chunk_id": row["chunk_id"],
                "item_id": row["item_id"],
                "chunk_index": row["chunk_index"],
                "content": row["content"],
                "item_title": row["item_title"],
                "source_type": row["source_type"],
                "url": row["url"],
            })

        matrix = np.stack(vectors)
        query_vec = query_embedding.astype(np.float32)

        q_norm = np.linalg.norm(query_vec)
        if q_norm > 0:
            query_vec = query_vec / q_norm

        m_norms = np.linalg.norm(matrix, axis=1)
        m_norms[m_norms == 0] = 1e-10

        similarities = np.dot(matrix, query_vec) / m_norms
        top_indices = np.argsort(similarities)[::-1]

        results: List[Citation] = []
        for idx in top_indices:
            score = float(similarities[idx])
            if score < min_similarity:
                continue
            
            meta = chunk_metadata[idx]
            results.append(
                Citation(
                    chunk_id=meta["chunk_id"],
                    item_id=meta["item_id"],
                    item_title=meta["item_title"],
                    source_type=meta["source_type"],
                    url=meta["url"],
                    chunk_index=meta["chunk_index"],
                    snippet=meta["content"],
                    similarity_score=round(score, 4),
                )
            )
            if len(results) >= top_k:
                break

        logger.info(f"Similarity search retrieved {len(results)} chunks (top_k={top_k}, highest_score={results[0].similarity_score if results else 0.0})")
        return results


vector_store = VectorStore()
