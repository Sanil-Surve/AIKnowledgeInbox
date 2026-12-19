import time
import json
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
import aiosqlite
from loguru import logger

from app.db.database import get_db
from app.schemas.auth import AdminLoginRequest, AdminLoginResponse, AdminMeResponse
from app.schemas.ingest import IngestRequest, IngestResponse
from app.schemas.item import ItemResponse, ItemListResponse, DeleteResponse
from app.schemas.query import QueryRequest, QueryResponse
from app.services.scraper import scrape_url
from app.services.chunker import chunk_text
from app.services.embeddings import embedding_service
from app.services.vector_store import vector_store
from app.services.rag import rag_service
from app.core.auth import create_admin_token, require_admin, verify_admin_credentials
from app.core.config import settings

router = APIRouter()


@router.post(
    "/admin/login",
    response_model=AdminLoginResponse,
    summary="Authenticate admin user and return bearer token",
)
async def admin_login(payload: AdminLoginRequest):
    if not verify_admin_credentials(payload.username.strip(), payload.password):
        logger.warning(f"Failed admin login attempt for username='{payload.username}'")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin username or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token, expires_in = create_admin_token(settings.ADMIN_USERNAME)
    logger.info(f"Admin login succeeded for '{settings.ADMIN_USERNAME}'")
    return AdminLoginResponse(
        access_token=token,
        username=settings.ADMIN_USERNAME,
        expires_in=expires_in,
    )


@router.get(
    "/admin/me",
    response_model=AdminMeResponse,
    summary="Verify current admin session token",
)
async def admin_me(admin_user: str = Depends(require_admin)):
    return AdminMeResponse(username=admin_user, authenticated=True)


@router.post(
    "/ingest",
    response_model=IngestResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Ingest plain text note or web URL",
)
async def ingest_content(
    payload: IngestRequest,
    db: aiosqlite.Connection = Depends(get_db),
    _admin_user: str = Depends(require_admin),
):
    start_time = time.perf_counter()
    logger.info(f"Received ingest request: source_type={payload.source_type}")

    title = payload.title
    raw_content = payload.content or ""
    url = payload.url

    # Handle URL scraping
    if payload.source_type == "url":
        try:
            scraped_title, scraped_content = await scrape_url(str(payload.url))
            if not title:
                title = scraped_title
            raw_content = scraped_content
        except Exception as e:
            logger.error(f"Scraping failed for URL {payload.url}: {str(e)}")
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Failed to process and scrape URL: {str(e)}",
            )
    else:
        # Note
        if not title:
            first_line = raw_content.strip().split("\n")[0]
            title = first_line[:60] if len(first_line) > 60 else first_line
            if not title:
                title = "Untitled Note"

    # Chunk the content
    chunks = chunk_text(raw_content)
    if not chunks:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Content resulted in 0 usable chunks.",
        )

    # Generate embeddings
    chunk_texts = [c["content"] for c in chunks]
    try:
        embeddings = await embedding_service.get_embeddings(chunk_texts)
    except Exception as e:
        logger.error(f"Embedding generation failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Embedding provider error: {str(e)}",
        )

    # Persist to database
    item_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc).isoformat()

    try:
        await db.execute(
            """
            INSERT INTO items (id, source_type, title, url, raw_content, created_at, chunk_count)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                item_id,
                payload.source_type,
                title,
                url,
                raw_content,
                created_at,
                len(chunks),
            ),
        )

        await vector_store.insert_chunks(
            db=db,
            item_id=item_id,
            chunks=chunks,
            embeddings=embeddings,
            created_at=created_at,
        )

        await db.commit()
    except Exception as e:
        await db.rollback()
        logger.error(f"Database error during ingestion: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save item to database: {str(e)}",
        )

    elapsed = (time.perf_counter() - start_time) * 1000
    logger.info(f"Ingested item '{title}' ({item_id}) with {len(chunks)} chunks in {elapsed:.2f}ms")

    return IngestResponse(
        id=item_id,
        source_type=payload.source_type,
        title=title,
        url=url,
        chunks_created=len(chunks),
        created_at=created_at,
        message=f"Successfully ingested and indexed {len(chunks)} chunk(s).",
    )


@router.get(
    "/items",
    response_model=ItemListResponse,
    summary="List all saved items",
)
async def list_items(
    db: aiosqlite.Connection = Depends(get_db),
    _admin_user: str = Depends(require_admin),
):
    cursor = await db.execute(
        """
        SELECT id, source_type, title, url, raw_content, chunk_count, created_at
        FROM items
        ORDER BY created_at DESC
        """
    )
    rows = await cursor.fetchall()
    items = [
        ItemResponse(
            id=row["id"],
            source_type=row["source_type"],
            title=row["title"],
            url=row["url"],
            raw_content=row["raw_content"],
            chunk_count=row["chunk_count"],
            created_at=row["created_at"],
        )
        for row in rows
    ]
    return ItemListResponse(items=items, total=len(items))


@router.delete(
    "/items/{item_id}",
    response_model=DeleteResponse,
    summary="Delete a saved item and its chunks",
)
async def delete_item(
    item_id: str,
    db: aiosqlite.Connection = Depends(get_db),
    _admin_user: str = Depends(require_admin),
):
    cursor = await db.execute("SELECT id FROM items WHERE id = ?", (item_id,))
    row = await cursor.fetchone()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Item with ID '{item_id}' not found.",
        )

    await db.execute("DELETE FROM items WHERE id = ?", (item_id,))
    await db.commit()
    logger.info(f"Deleted item {item_id} and associated chunks.")
    return DeleteResponse(id=item_id, message="Item and its chunks deleted successfully.")


@router.post(
    "/query",
    response_model=QueryResponse,
    summary="Ask a question over saved knowledge with RAG (standard)",
)
async def query_knowledge(
    payload: QueryRequest,
    db: aiosqlite.Connection = Depends(get_db),
):
    start_time = time.perf_counter()
    logger.info(f"Received query: '{payload.question}' (top_k={payload.top_k})")

    # Embed query question
    try:
        query_embeddings = await embedding_service.get_embeddings(payload.question)
        if not query_embeddings:
            raise ValueError("Failed to generate query embedding.")
        query_vec = query_embeddings[0]
    except Exception as e:
        logger.error(f"Query embedding generation failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Embedding error on query: {str(e)}",
        )

    # Retrieve relevant chunks
    try:
        citations = await vector_store.similarity_search(
            db=db,
            query_embedding=query_vec,
            top_k=payload.top_k,
            min_similarity=payload.min_similarity,
        )
    except Exception as e:
        logger.error(f"Vector search failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Vector search error: {str(e)}",
        )

    # Generate answer via LLM
    try:
        answer, model_used = await rag_service.generate_answer(
            question=payload.question,
            citations=citations,
        )
    except Exception as e:
        logger.error(f"RAG generation failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"LLM generation error: {str(e)}",
        )

    elapsed_ms = (time.perf_counter() - start_time) * 1000
    return QueryResponse(
        question=payload.question,
        answer=answer,
        citations=citations,
        retrieval_count=len(citations),
        model_used=model_used,
        execution_time_ms=round(elapsed_ms, 2),
    )


@router.post(
    "/query/stream",
    summary="Ask a question with Server-Sent Events (SSE) streaming tokens",
)
async def query_knowledge_stream(
    payload: QueryRequest,
    db: aiosqlite.Connection = Depends(get_db),
):
    start_time = time.perf_counter()
    logger.info(f"Starting SSE stream query: '{payload.question}'")

    # 1. Embed query
    try:
        query_embeddings = await embedding_service.get_embeddings(payload.question)
        if not query_embeddings:
            raise ValueError("Failed to generate query embedding.")
        query_vec = query_embeddings[0]
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Embedding error on query: {str(e)}",
        )

    # 2. Retrieve chunks while db is open
    try:
        citations = await vector_store.similarity_search(
            db=db,
            query_embedding=query_vec,
            top_k=payload.top_k,
            min_similarity=payload.min_similarity,
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Vector search error: {str(e)}",
        )

    citations_data = [c.model_dump() for c in citations]

    async def event_generator():
        try:
            # Send citations event immediately
            yield f"data: {json.dumps({'type': 'citations', 'citations': citations_data, 'model': settings.CHAT_MODEL})}\n\n"

            # Stream tokens from LLM
            async for token in rag_service.generate_answer_stream(payload.question, citations):
                yield f"data: {json.dumps({'type': 'token', 'content': token})}\n\n"

            elapsed_ms = (time.perf_counter() - start_time) * 1000
            yield f"data: {json.dumps({'type': 'done', 'execution_time_ms': round(elapsed_ms, 2)})}\n\n"
        except Exception as e:
            logger.exception(f"SSE stream error: {str(e)}")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/health", summary="Health check endpoint")
async def health_check(db: aiosqlite.Connection = Depends(get_db)):
    try:
        cursor_items = await db.execute("SELECT COUNT(*) as count FROM items")
        items_count = (await cursor_items.fetchone())["count"]

        cursor_chunks = await db.execute("SELECT COUNT(*) as count FROM chunks")
        chunks_count = (await cursor_chunks.fetchone())["count"]

        has_api_key = bool(settings.OPENROUTER_API_KEY and not settings.OPENROUTER_API_KEY.startswith("your_openrouter"))

        return {
            "status": "healthy",
            "items_count": items_count,
            "chunks_count": chunks_count,
            "embedding_model": settings.EMBEDDING_MODEL,
            "chat_model": settings.CHAT_MODEL,
            "openrouter_configured": has_api_key,
        }
    except Exception as e:
        logger.error(f"Health check failed: {str(e)}")
        return {
            "status": "unhealthy",
            "error": str(e),
        }
