import html as html_lib
import re
from typing import List, Optional, Tuple
import httpx
from bs4 import BeautifulSoup, Tag
from loguru import logger
from readability import Document


HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}

NOISE_TAGS = ["script", "style", "noscript", "svg", "iframe", "template", "canvas"]
CHROME_TAGS = ["nav", "footer", "form"]
BLOCK_TAGS = {
    "h1", "h2", "h3", "h4", "h5", "h6",
    "p", "li", "blockquote", "pre",
    "td", "th", "dt", "dd", "figcaption",
}
SHORT_NOISE_PATTERNS = re.compile(
    r"^(skip to (main )?content|menu|close|search|home|back to top|read more|learn more|get started)$",
    re.IGNORECASE,
)


def _clean_line(text: str) -> str:
    return re.sub(r"\s+", " ", html_lib.unescape(text)).strip()


def _strip_boilerplate(soup: BeautifulSoup, strip_aside: bool = True) -> None:
    """Removes scripts, styles, navigation, footers, and small header/aside chrome."""
    for tag in soup(NOISE_TAGS + CHROME_TAGS):
        tag.decompose()

    # Remove <header> only when it acts as a site navbar rather than hero/article content
    for header in soup.find_all("header"):
        if not isinstance(header, Tag):
            continue
        has_h1 = header.find("h1") is not None
        text_len = len(_clean_line(header.get_text(" ", strip=True)))
        if not has_h1 and text_len < 300:
            header.decompose()

    if strip_aside:
        for aside in soup.find_all("aside"):
            aside.decompose()


def _extract_blocks(root: Tag) -> List[str]:
    """Extracts readable paragraph, heading, list, and code blocks cleanly."""
    blocks: List[str] = []
    seen_short: set[str] = set()

    for el in root.find_all(BLOCK_TAGS):
        if not isinstance(el, Tag):
            continue
        # Avoid duplicating parent containers that wrap child block tags
        if el.name != "pre" and el.find(BLOCK_TAGS):
            continue

        if el.name == "pre":
            raw_pre = html_lib.unescape(el.get_text("\n"))
            lines = [line.rstrip() for line in raw_pre.splitlines() if line.strip()]
            text = "\n".join(lines).strip()
        else:
            text = _clean_line(el.get_text(" ", strip=True))

        if len(text) < 3 or SHORT_NOISE_PATTERNS.match(text):
            continue

        if len(text) < 80:
            if text in seen_short:
                continue
            seen_short.add(text)

        blocks.append(text)

    return blocks


def _extract_plain_lines(root: Tag) -> List[str]:
    """Fallback line extraction for pages structured with generic divs/spans."""
    raw_text = html_lib.unescape(root.get_text(separator="\n"))
    lines: List[str] = []
    seen_short: set[str] = set()

    for raw_line in raw_text.splitlines():
        line = _clean_line(raw_line)
        if len(line) < 3 or SHORT_NOISE_PATTERNS.match(line):
            continue
        if len(line) < 80:
            if line in seen_short:
                continue
            seen_short.add(line)
        lines.append(line)

    return lines


def _extract_text_from_soup(soup: BeautifulSoup, strip_aside: bool = True) -> str:
    _strip_boilerplate(soup, strip_aside=strip_aside)
    root: Optional[Tag] = soup.find("main")
    if root is None or len(_clean_line(root.get_text(" ", strip=True))) < 150:
        root = soup.body if soup.body else soup

    blocks = _extract_blocks(root)
    block_text = "\n\n".join(blocks)

    plain_lines = _extract_plain_lines(root)
    plain_text = "\n\n".join(plain_lines)

    # Prefer structured block extraction unless generic div-based markup dominates
    if not block_text:
        return plain_text
    if len(plain_text) > 250 and len(block_text) < len(plain_text) * 0.65:
        return plain_text
    return block_text


def _extract_title(soup: BeautifulSoup, url: str, doc_title: str = "") -> str:
    og_title = soup.find("meta", property="og:title")
    if og_title and og_title.get("content"):
        title = _clean_line(str(og_title["content"]))
        if title:
            return title

    if soup.title and soup.title.string:
        title = _clean_line(soup.title.string)
        if title:
            return title

    if doc_title:
        title = _clean_line(doc_title)
        if title:
            return title

    return url.split("://")[-1].split("?")[0]


def _extract_meta_description(soup: BeautifulSoup) -> str:
    for attrs in ({"name": "description"}, {"property": "og:description"}):
        tag = soup.find("meta", attrs=attrs)
        if tag and tag.get("content"):
            desc = _clean_line(str(tag["content"]))
            if desc:
                return desc
    return ""


def extract_content_from_html(raw_html: str, url: str = "") -> Tuple[str, str]:
    """
    Extracts (title, cleaned_text_content) from HTML using Readability for article pages
    and full-page structured extraction when Readability misses multi-section content.
    """
    full_soup = BeautifulSoup(raw_html, "lxml")
    meta_desc = _extract_meta_description(full_soup)

    readability_text = ""
    doc_title = ""
    try:
        doc = Document(raw_html)
        doc_title = doc.title() or ""
        summary_html = doc.summary()
        article_soup = BeautifulSoup(summary_html, "lxml")
        readability_text = _extract_text_from_soup(article_soup, strip_aside=True)
    except Exception as e:
        logger.warning(f"Readability extraction failed, falling back to full-page parser: {e}")

    title = _extract_title(full_soup, url, doc_title=doc_title)
    full_page_text = _extract_text_from_soup(full_soup, strip_aside=True)

    # Use Readability only if it captured substantial content relative to the full page.
    # Otherwise (common on company websites / landing pages), keep the full-page extraction.
    if (
        readability_text
        and len(readability_text) >= 800
        and (not full_page_text or len(readability_text) >= len(full_page_text) * 0.45)
    ):
        normalized_text = readability_text
    elif len(full_page_text) >= len(readability_text):
        normalized_text = full_page_text
    else:
        normalized_text = readability_text

    if meta_desc and len(normalized_text) < 500 and meta_desc.lower() not in normalized_text.lower():
        normalized_text = f"{meta_desc}\n\n{normalized_text}".strip()

    if not normalized_text:
        raise ValueError("Could not extract any readable text from the provided URL.")

    return title, normalized_text


async def scrape_url(url: str, timeout_seconds: float = 15.0) -> Tuple[str, str]:
    """
    Fetches the web page at `url`, extracts the main content and page title.
    Returns: (title, cleaned_text_content)
    """
    logger.info(f"Fetching URL: {url}")

    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=timeout_seconds, headers=HEADERS) as client:
            response = await client.get(url)
            response.raise_for_status()
            content_type = response.headers.get("content-type", "").split(";")[0].strip().lower()
            raw_text = response.text
    except httpx.HTTPStatusError as e:
        logger.error(f"HTTP error fetching {url}: {e.response.status_code}")
        raise ValueError(f"Failed to fetch URL ({e.response.status_code}): {url}") from e
    except httpx.RequestError as e:
        logger.error(f"Network error fetching {url}: {str(e)}")
        raise ValueError(f"Network error accessing URL: {str(e)}") from e

    if content_type in {"text/plain", "text/markdown"}:
        lines = [_clean_line(line) for line in raw_text.splitlines() if line.strip()]
        normalized_text = "\n\n".join(lines)
        if not normalized_text:
            raise ValueError("Fetched text document was empty.")
        title = url.split("://")[-1].split("?")[0]
        logger.info(f"Successfully fetched plain text {url} -> Length: {len(normalized_text)} chars")
        return title, normalized_text

    if content_type and content_type not in {"text/html", "application/xhtml+xml"}:
        raise ValueError(
            f"Unsupported content type '{content_type}'. Only HTML pages and plain text URLs are supported."
        )

    title, normalized_text = extract_content_from_html(raw_text, url=url)
    logger.info(f"Successfully scraped {url} -> Title: '{title}', Length: {len(normalized_text)} chars")
    return title, normalized_text
