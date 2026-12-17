import uuid
import time
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from loguru import logger

from app.core.config import settings
from app.core.logger import request_id_ctx
from app.db.database import init_db
from app.api.endpoints import router as api_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info("Starting AI Knowledge Inbox Backend...")
    await init_db()
    logger.info("Application ready to accept requests.")
    yield
    # Shutdown
    logger.info("Shutting down AI Knowledge Inbox Backend...")


app = FastAPI(
    title="AI Knowledge Inbox API",
    description="Minimal production-style RAG web app for ingesting notes/URLs and semantic querying with citations.",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS if isinstance(settings.CORS_ORIGINS, list) else ["*"],
    allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def correlation_id_and_timing_middleware(request: Request, call_next):
    req_id = request.headers.get("X-Request-ID", str(uuid.uuid4())[:8])
    token = request_id_ctx.set(req_id)
    start_time = time.perf_counter()

    logger.info(f"-> {request.method} {request.url.path}")
    try:
        response = await call_next(request)
        process_time_ms = (time.perf_counter() - start_time) * 1000
        response.headers["X-Request-ID"] = req_id
        response.headers["X-Process-Time-Ms"] = f"{process_time_ms:.2f}"
        logger.info(f"<- {request.method} {request.url.path} [{response.status_code}] ({process_time_ms:.2f}ms)")
        return response
    except Exception as exc:
        process_time_ms = (time.perf_counter() - start_time) * 1000
        logger.exception(f"Unhandled server error: {exc}")
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "Internal server error occurred.", "request_id": req_id},
        )
    finally:
        request_id_ctx.reset(token)


# Include API routes under both /api and root
app.include_router(api_router, prefix="/api")
app.include_router(api_router)


@app.get("/")
async def root():
    return {
        "message": "AI Knowledge Inbox API is running",
        "docs": "/docs",
        "health": "/health",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.HOST, port=settings.PORT, reload=True)
