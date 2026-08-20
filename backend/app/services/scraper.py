import httpx
import re
from bs4 import BeautifulSoup
from readability import Document
from loguru import logger
from typing import Tuple


HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}


async def scrape_url(url: str, timeout_seconds: float = 15.0) -> Tuple[str, str]:
    """
    Fetches the web page at `url`, extracts the main article content and page title.
    Returns: (title, cleaned_text_content)
    """
    logger.info(f"Fetching URL: {url}")
    
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=timeout_seconds, headers=HEADERS) as client:
            response = await client.get(url)
            response.raise_for_status()
            raw_html = response.text
    except httpx.HTTPStatusError as e:
        logger.error(f"HTTP error fetching {url}: {e.response.status_code}")
        raise ValueError(f"Failed to fetch URL ({e.response.status_code}): {url}") from e
    except httpx.RequestError as e:
        logger.error(f"Network error fetching {url}: {str(e)}")
        raise ValueError(f"Network error accessing URL: {str(e)}") from e

    # Extract title and cleaned content
    soup = BeautifulSoup(raw_html, "html.parser")
    
    # Try getting title from document / title tag / og:title
    title = ""
    og_title = soup.find("meta", property="og:title")
    if og_title and og_title.get("content"):
        title = og_title["content"].strip()
    elif soup.title and soup.title.string:
        title = soup.title.string.strip()
    else:
        title = url.split("://")[-1].split("?")[0]

    # Try Readability extraction first (identifies main article block)
    cleaned_text = ""
    try:
        doc = Document(raw_html)
        summary_html = doc.summary()
        doc_title = doc.title()
        if doc_title and not title:
            title = doc_title.strip()

        article_soup = BeautifulSoup(summary_html, "html.parser")
        # Remove noisy tags
        for tag in article_soup(["script", "style", "nav", "footer", "header", "aside", "form", "svg"]):
            tag.decompose()
        
        cleaned_text = article_soup.get_text(separator="\n")
    except Exception as e:
        logger.warning(f"Readability extraction failed, falling back to basic soup: {e}")

    # Fallback to BeautifulSoup clean text if readability extracted too little
    if not cleaned_text or len(cleaned_text.strip()) < 100:
        for tag in soup(["script", "style", "nav", "footer", "header", "aside", "form", "svg", "noscript"]):
            tag.decompose()
        cleaned_text = soup.get_text(separator="\n")

    # Clean up whitespace and empty lines
    lines = [line.strip() for line in cleaned_text.splitlines() if line.strip()]
    normalized_text = "\n\n".join(lines)

    if not normalized_text:
        raise ValueError("Could not extract any readable text from the provided URL.")

    logger.info(f"Successfully scraped {url} -> Title: '{title}', Length: {len(normalized_text)} chars")
    return title, normalized_text
