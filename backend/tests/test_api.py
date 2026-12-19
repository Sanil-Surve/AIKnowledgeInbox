import pytest
import os
import sys
import tempfile
from unittest.mock import patch, AsyncMock

# Ensure backend root is on sys.path
backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

# Set temporary database path for tests
temp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["DATABASE_PATH"] = temp_db.name
os.environ["OPENROUTER_API_KEY"] = ""  # Test with mock mode

from fastapi.testclient import TestClient
from app.main import app
from app.core.config import settings
from app.services.chunker import chunk_text, count_tokens
from app.services.scraper import extract_content_from_html


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def admin_headers(client):
    res = client.post(
        "/admin/login",
        json={
            "username": settings.ADMIN_USERNAME,
            "password": settings.ADMIN_PASSWORD,
        },
    )
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_chunker_basic():
    text = "This is a simple short note about Python and AI."
    chunks = chunk_text(text, chunk_size=100, chunk_overlap=20)
    assert len(chunks) == 1
    assert chunks[0]["chunk_index"] == 0
    assert "Python" in chunks[0]["content"]


def test_chunker_long_text():
    paragraph = "Machine learning enables systems to automatically learn from data. " * 30
    chunks = chunk_text(paragraph, chunk_size=50, chunk_overlap=10)
    assert len(chunks) > 1
    for i, c in enumerate(chunks):
        assert c["chunk_index"] == i
        assert len(c["content"]) > 0


def test_chunker_empty():
    assert chunk_text("") == []
    assert chunk_text("   ") == []


def test_scraper_multi_section_landing_page():
    html = """
    <html>
      <head><title>Acme Cloud Solutions</title></head>
      <body>
        <nav><a href="/">Home</a><a href="/pricing">Pricing</a></nav>
        <section>
          <h1>Enterprise Cloud &amp; Software Engineering</h1>
          <p>We build scalable APIs, Kubernetes clusters, and managed cloud platforms for growing teams.</p>
          <h2>Core Services</h2>
          <ul>
            <li>Custom Python and FastAPI backend engineering</li>
            <li>Dedicated VPS and container hosting with automated backups</li>
            <li>24/7 infrastructure monitoring and security hardening</li>
          </ul>
          <h2>Customer Testimonial</h2>
          <p>Working with Acme Cloud Solutions made our migration smooth, reliable, and fast from day one to launch!</p>
        </section>
        <footer>Copyright 2026 Acme Cloud</footer>
      </body>
    </html>
    """
    title, text = extract_content_from_html(html, url="https://example.com")
    assert title == "Acme Cloud Solutions"
    assert "Enterprise Cloud & Software Engineering" in text
    assert "Custom Python and FastAPI backend engineering" in text
    assert "Dedicated VPS and container hosting" in text
    assert "Copyright 2026 Acme Cloud" not in text


def test_scraper_div_heavy_fallback():
    long_div_content = " ".join(["Scalable vector search and retrieval pipeline details."] * 10)
    html = f"""
    <html>
      <head><title>Div Layout Page</title></head>
      <body>
        <div class="hero"><span>{long_div_content}</span></div>
      </body>
    </html>
    """
    title, text = extract_content_from_html(html, url="https://example.com/divs")
    assert title == "Div Layout Page"
    assert "Scalable vector search and retrieval pipeline details." in text


def test_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert "items_count" in data
    assert "chunks_count" in data


def test_admin_auth_endpoints(client, admin_headers):
    # Invalid login fails
    bad_res = client.post("/admin/login", json={"username": "admin", "password": "wrong-password"})
    assert bad_res.status_code == 401

    # Protected endpoints fail without token
    assert client.get("/admin/me").status_code == 401
    assert client.get("/items").status_code == 401
    assert client.post("/ingest", json={"source_type": "note", "content": "Unauthorized"}).status_code == 401
    assert client.delete("/items/non-existent").status_code == 401

    # Invalid token fails
    assert client.get("/admin/me", headers={"Authorization": "Bearer invalid.token"}).status_code == 401

    # Valid token succeeds
    me_res = client.get("/admin/me", headers=admin_headers)
    assert me_res.status_code == 200
    assert me_res.json()["username"] == settings.ADMIN_USERNAME
    assert me_res.json()["authenticated"] is True


def test_ingest_note_validation_error(client, admin_headers):
    res = client.post("/ingest", json={"source_type": "note", "content": ""}, headers=admin_headers)
    assert res.status_code == 422


def test_ingest_url_validation_error(client, admin_headers):
    res = client.post("/ingest", json={"source_type": "url", "url": "not-a-valid-url"}, headers=admin_headers)
    assert res.status_code == 422


def test_ingest_and_query_flow(client, admin_headers):
    # 1. Ingest Note (admin protected)
    payload = {
        "source_type": "note",
        "title": "Quantum Computing Notes",
        "content": "Quantum computers use qubits which can exist in superpositions. Unlike classical bits that are either 0 or 1, qubits represent complex probability amplitudes.",
    }
    res = client.post("/ingest", json=payload, headers=admin_headers)
    assert res.status_code == 201
    data = res.json()
    assert data["title"] == "Quantum Computing Notes"
    assert data["chunks_created"] >= 1
    item_id = data["id"]

    # 2. List items (admin protected)
    res = client.get("/items", headers=admin_headers)
    assert res.status_code == 200
    items_data = res.json()
    assert items_data["total"] >= 1
    assert any(it["id"] == item_id for it in items_data["items"])

    # 3. Query Standard (public chat endpoint)
    query_payload = {
        "question": "What is superposition in quantum computing?",
        "top_k": 3,
    }
    res = client.post("/query", json=query_payload)
    assert res.status_code == 200
    q_data = res.json()
    assert len(q_data["citations"]) > 0
    assert q_data["citations"][0]["item_title"] == "Quantum Computing Notes"
    assert "answer" in q_data
    assert "execution_time_ms" in q_data

    # 4. Query SSE Stream (public chat endpoint)
    res_stream = client.post("/query/stream", json=query_payload)
    assert res_stream.status_code == 200
    assert "text/event-stream" in res_stream.headers["content-type"]
    stream_content = res_stream.text
    assert "data: " in stream_content
    assert "citations" in stream_content

    # 5. Mock Scrape URL Ingest (admin protected)
    with patch("app.api.endpoints.scrape_url", new_callable=AsyncMock) as mock_scrape:
        mock_scrape.return_value = (
            "FastAPI Documentation",
            "FastAPI is a modern, fast (high-performance), web framework for building APIs with Python 3.8+ based on standard Python type hints.",
        )
        url_payload = {
            "source_type": "url",
            "url": "https://fastapi.tiangolo.com/",
        }
        res_url = client.post("/ingest", json=url_payload, headers=admin_headers)
        assert res_url.status_code == 201
        url_data = res_url.json()
        assert url_data["title"] == "FastAPI Documentation"
        url_item_id = url_data["id"]

    # 6. Delete items (admin protected)
    del_res = client.delete(f"/items/{item_id}", headers=admin_headers)
    assert del_res.status_code == 200
    del_res2 = client.delete(f"/items/{url_item_id}", headers=admin_headers)
    assert del_res2.status_code == 200
