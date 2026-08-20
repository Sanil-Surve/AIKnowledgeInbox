# AI Knowledge Inbox

> A minimal, production-style Retrieval-Augmented Generation (RAG) web application enabling users to save notes and web URLs, search semantically with vector embeddings, and receive grounded answers with precise source citations.

---

## 🌟 Overview & Features

- **Content Ingestion**:
  - Save plain text notes with custom or auto-generated titles.
  - Ingest web URLs with server-side scraping (HTML boilerplate stripping, metadata extraction, readability filtering).
- **Intentional Chunking & Embeddings**:
  - Token-aware sliding window chunking with sentence/paragraph boundary awareness.
  - Seamless vectorization via OpenRouter embeddings (e.g., `openai/text-embedding-3-small` or `nvidia/llama-3.2-nv-embedqa-1b-v2`).
- **Zero-Infra Vector Storage**:
  - SQLite with binary serialized float32 embedding blobs and SIMD-accelerated NumPy cosine similarity search.
- **RAG & Grounded Q&A**:
  - Semantic retrieval of top-K chunks with configurable similarity threshold.
  - LLM synthesis via OpenRouter chat models (e.g., `meta-llama/llama-3.3-70b-instruct:free`, `google/gemini-2.0-flash-lite-001`, or `openai/gpt-4o-mini`).
  - Strict grounding prompt with interactive cited source snippets and match percentages.
- **Modern Clean Frontend**:
  - React 18 + Vite + TypeScript + Tailwind CSS + Lucide Icons.
  - Split-screen workspace on desktop with responsive mobile navigation tabs.
  - Live system health status, item inspection modal, and deletion capability.

---

## 🏗️ Architecture

```mermaid
flowchart TD
    subgraph Frontend["Frontend (React + Vite + TypeScript + Tailwind)"]
        UI_Ingest["Ingestion Form (Note / URL)"]
        UI_Inbox["Saved Items Inbox (Metadata, Chunks, Search)"]
        UI_QA["Q&A Interface (Query, Markdown Answer, Source Citations)"]
    end

    subgraph Backend["FastAPI Backend (Python 3.11)"]
        API["REST API (/ingest, /items, /query, /health)"]
        Scraper["URL Scraper & Cleaner (httpx + BeautifulSoup4 + Readability)"]
        Chunker["Token-Aware Chunker (Sliding Window + Overlap)"]
        EmbeddingSvc["OpenRouter Embedding Client"]
        VectorStore["SQLite + NumPy Vector Store (Cosine Similarity)"]
        RAGSvc["RAG Pipeline (Context Builder + OpenRouter LLM)"]
    end

    subgraph External["External Services & Storage"]
        OpenRouter["OpenRouter API (Embeddings & Chat Models)"]
        SQLiteDB[("SQLite Database (items & chunks)")]
    end

    UI_Ingest -->|POST /ingest| API
    UI_Inbox -->|GET /items| API
    UI_QA -->|POST /query| API

    API --> Scraper
    API --> Chunker
    Chunker --> EmbeddingSvc
    EmbeddingSvc --> OpenRouter
    API --> VectorStore
    VectorStore --> SQLiteDB
    API --> RAGSvc
    RAGSvc --> VectorStore
    RAGSvc --> OpenRouter
```

---

## 📁 Project Structure

```
AIKnowledgeInbox/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── endpoints.py      # REST endpoints (/ingest, /items, /query, /health)
│   │   ├── core/
│   │   │   ├── config.py         # Pydantic Settings & environment config
│   │   │   └── logger.py         # Loguru structured logging with request correlation IDs
│   │   ├── db/
│   │   │   └── database.py       # SQLite connection & schema initialization
│   │   ├── schemas/
│   │   │   ├── ingest.py         # Ingestion request/response schemas
│   │   │   ├── item.py           # Saved item schemas
│   │   │   └── query.py          # RAG query & Citation schemas
│   │   ├── services/
│   │   │   ├── scraper.py        # Async URL scraper with Readability & BeautifulSoup4
│   │   │   ├── chunker.py        # Token-aware recursive sliding window chunker
│   │   │   ├── embeddings.py     # OpenRouter vectorization client with normalization
│   │   │   ├── vector_store.py   # NumPy cosine similarity search over SQLite chunks
│   │   │   └── rag.py            # Context builder and LLM synthesis service
│   │   └── main.py               # FastAPI application setup and middleware
│   ├── tests/
│   │   └── test_api.py           # Pytest unit & integration test suite
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Header.tsx        # Brand & live health status badge
│   │   │   ├── IngestPanel.tsx   # Text note and Web URL ingestion forms
│   │   │   ├── SavedItemsList.tsx# Searchable items inbox with inspection modal
│   │   │   └── QueryPanel.tsx    # RAG question interface with expandable citations
│   │   ├── services/
│   │   │   └── api.ts            # Typed Fetch API client
│   │   ├── types/
│   │   │   └── index.ts          # TypeScript domain interfaces
│   │   ├── App.tsx               # Main layout and state synchronization
│   │   ├── index.css             # Tailwind base and utility styling
│   │   └── main.tsx
│   ├── package.json
│   ├── vite.config.ts
│   └── tailwind.config.js
├── .env.example
└── README.md
```

---

## 🚀 Getting Started

### 1. Prerequisites
- **Python 3.10+** (Tested on Python 3.11)
- **Node.js 18+** & **npm**
- **OpenRouter API Key** (Get free/pay-as-you-go keys at [openrouter.ai](https://openrouter.ai/keys))

---

### 2. Backend Setup

```bash
# 1. Navigate to backend
cd backend

# 2. Create and activate virtual environment
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Configure environment
cp .env.example .env
# Edit .env and paste your OPENROUTER_API_KEY

# 5. Run automated tests
PYTHONPATH=.. pytest tests/test_api.py -v

# 6. Start FastAPI server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
API server will run on `http://localhost:8000`. Interactive OpenAPI documentation is available at `http://localhost:8000/docs`.

---

### 3. Frontend Setup

```bash
# 1. Open a new terminal and navigate to frontend
cd frontend

# 2. Install dependencies
npm install

# 3. Start Vite development server
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## 📡 API Specification

| Method | Endpoint | Description | Request Body / Params | Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/ingest` | Ingest note or scrape web URL | `{ "source_type": "note"\|"url", "content"?: "...", "url"?: "...", "title"?: "..." }` | `201 Created` with `chunks_created`, `id` |
| `GET` | `/api/items` | List all saved items and metadata | None | `{ "items": [...], "total": N }` |
| `DELETE` | `/api/items/{id}` | Delete item and its chunk vectors | Item UUID path parameter | `{ "id": "...", "message": "..." }` |
| `POST` | `/api/query` | Standard RAG search & answer | `{ "question": "...", "top_k": 4, "min_similarity": 0.0 }` | `{ "answer": "...", "citations": [...], "execution_time_ms": N }` |
| `POST` | `/api/query/stream` | Real-time SSE streaming RAG answer | `{ "question": "...", "top_k": 4, "min_similarity": 0.0 }` | `text/event-stream` yielding citation & token events |
| `GET` | `/api/health` | System and OpenRouter health check | None | `{ "status": "healthy", "items_count": N, "chunks_count": N }` |

---

## 🧠 Non-Functional Expectations & Trade-Off Analysis

### 1. Chunking Approach Rationale
* **Token-Aware Recursive Windowing**: Rather than arbitrary character splitting (which can slice words in half) or basic sentence splitting (which creates high variance in chunk lengths), our chunker uses `tiktoken` to enforce precise token boundaries (`CHUNK_SIZE=400`).
* **Semantic Hierarchy**: Text is split on natural linguistic boundaries: paragraphs (`\n\n`) first, then sentences, and only words as a last resort.
* **Overlapping Context Window (`CHUNK_OVERLAP=80`)**: Sliding overlap preserves continuity across chunk boundaries so queries matching facts split across adjacent chunks are not lost during retrieval.
* **Single-Chunk Preservation**: Notes smaller than `CHUNK_SIZE` remain intact as a single atomic chunk to retain full context without artificial fragmentation.

---

### 2. Vector Store Choice: SQLite + NumPy BLAS
* **Zero Infrastructure Overhead**: Using SQLite for relational metadata + binary vector storage avoids running Docker containers, external hosted vector databases, or complex native C++ compiled extensions.
* **Compact Storage**: Embeddings are stored as raw binary float32 byte buffers (`vec.astype(np.float32).tobytes()`). A 1536-dimensional vector takes only ~6 KB of disk space.
* **SIMD/BLAS Vectorized Dot Product**: On query, binary buffers are converted into a contiguous 2D NumPy array matrix `(N, D)`. NumPy leverages BLAS/Accelerate vectorization instructions to compute cosine similarities in < 2ms for thousands of vectors.

---

### 3. What Breaks at Scale?

| Bottleneck | Problem at Scale | Impact |
| :--- | :--- | :--- |
| **NumPy Matrix Scan** | `O(N)` linear search over all vectors in memory. | 1,000,000 vectors with 1536 dimensions requires ~6 GB of RAM and search latency grows to > 100ms. |
| **SQLite Write Concurrency** | SQLite locks the database file during write transactions (`BEGIN IMMEDIATE`). | High concurrent ingestion traffic creates lock contention and database busy errors. |
| **Synchronous Ingestion** | `POST /ingest` synchronously fetches the external URL, extracts HTML, chunks text, and calls the embedding API. | Slow external websites or large PDFs cause HTTP request timeouts and client disconnections. |
| **LLM Context Saturation** | Passing large `top_k` chunk snippets to the LLM increases token costs, latency, and "lost in the middle" attention degradation. | Increased cost, higher TTFT (Time to First Token), and potential hallucinations. |

---

### 4. Production Changes & Roadmap

To evolve this minimal prototype into an enterprise-grade high-throughput knowledge system:
1. **Asynchronous Background Ingestion**:
   - Move URL scraping and embedding generation to a background task queue (Celery, Temporal, or Redis Streams).
   - Return a `202 Accepted` job ID on ingest, updating the frontend via WebSockets or Server-Sent Events (SSE).
2. **Dedicated Vector Indexing**:
   - Migrate to `pgvector` with HNSW (Hierarchical Navigable Small World) indexing or a dedicated vector database (Qdrant, Pinecone) for sub-millisecond approximate nearest neighbor (ANN) search over millions of vectors.
3. **Hybrid Search & Reranking**:
   - Implement **Hybrid Search**: Combine dense vector retrieval with sparse keyword BM25 retrieval using Reciprocal Rank Fusion (RRF).
   - Add a cross-encoder reranker (e.g. Cohere Rerank or BGE-Reranker) to evaluate the top-20 retrieved candidates before feeding top-4 into the LLM context.
4. **Streaming Responses**:
   - Implement token streaming (`ReadableStream` on frontend + FastAPI `StreamingResponse`) to deliver answers with sub-second Time To First Token.
5. **Headless Browser Scraping**:
   - Use Playwright / Puppeteer with proxy rotation and ad-blockers to extract content from JavaScript-heavy Single Page Applications (SPAs) and paywalled articles.
6. **Multi-Tenancy & Security**:
   - Add JWT authentication, rate limiting, and row-level security (RLS) to enforce strict user tenant isolation.

---

## 🧪 Testing

The repository includes automated unit and integration tests covering chunking heuristics, validation, error handling, mock URL scraping, and end-to-end RAG query flows:

```bash
# Run pytest from project root
PYTHONPATH=. backend/venv/bin/pytest backend/tests/test_api.py -v
```

---

## 📜 License
MIT License. Built as an interview assignment for Turium AI.
