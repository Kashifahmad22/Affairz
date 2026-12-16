from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

from ..ai.base import AiProvider, check_article_draft

# Single shared marker; the API refuses to approve articles containing it (apps/api/src/modules/imports/approve.ts ARTICLE_PLACEHOLDER).
PLACEHOLDER = "TODO: write summary"
SKIP_TAGS = {"script", "style", "head", "noscript"}
BLOCK_TAGS = {"p", "div", "br", "li", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "section", "article", "blockquote"}


class _Stripper(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in SKIP_TAGS:
            self._skip += 1
        elif tag in BLOCK_TAGS:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in SKIP_TAGS and self._skip:
            self._skip -= 1
        elif tag in BLOCK_TAGS:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)


def html_to_text(html: str) -> str:
    stripper = _Stripper()
    stripper.feed(html)
    stripper.close()
    lines = (" ".join(line.split()) for line in "".join(stripper.parts).splitlines())
    return "\n".join(line for line in lines if line)


def read_source_text(path: Path) -> str:
    raw = Path(path).read_text(encoding="utf-8")
    return html_to_text(raw) if Path(path).suffix.lower() in (".html", ".htm") else raw.strip()


def build_article_item(
    text: str,
    *,
    source_name: str,
    original_url: str,
    published_at: str,
    retrieved_at: str,
    content_kind: str,
    provider: AiProvider | None,
    subjects: list[str],
) -> dict:
    """One ARTICLE import item. Provenance (URL, dates, sourceText) always comes from the caller, never the model."""
    if not text.strip():
        raise ValueError("source text is empty")
    base = {
        "contentKind": content_kind,
        "originalUrl": original_url,
        "publishedAt": published_at,
        "retrievedAt": retrieved_at,
        "sourceText": text,
    }
    if provider is None:
        first = next(line.strip() for line in text.splitlines() if line.strip())
        return {"headlineEn": first[:300], "summaryEn": PLACEHOLDER, "contentEn": PLACEHOLDER, **base, "aiDrafted": False}
    draft = check_article_draft(provider.draft_article(text, source_name, subjects), subjects)  # re-checked even for custom providers
    return {**draft, **base, "aiDrafted": True}


def build_article_document(source_name: str, items: list[dict]) -> dict:
    return {"formatVersion": 1, "kind": "ARTICLE", "source": {"name": source_name}, "items": items}


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
