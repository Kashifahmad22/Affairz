import re
from dataclasses import dataclass, field

from ..pdf.text import PageText
from .bilingual import split_languages

QUESTION_START = re.compile(r"^\s*(\d{1,3})[.)]\s+(.*)$")
OPTION_START = re.compile(r"^\s*\(?([a-dA-D])[.)](?:\s+(.*))?$")
MARKS = re.compile(r"(\d+)\s*(?:marks|अंक)", re.IGNORECASE)
WORDS = re.compile(r"(\d+)\s*(?:words|शब्द)", re.IGNORECASE)


@dataclass
class ParsedOption:
    label: str
    text_en: str | None
    text_hi: str | None


@dataclass
class ParsedQuestion:
    number: int
    page: int
    question_en: str | None
    question_hi: str | None
    options: list[ParsedOption] = field(default_factory=list)
    marks: int | None = None
    word_limit: int | None = None
    method: str = "PDF_TEXT"
    confidence: float = 1.0


@dataclass
class _Draft:
    number: int
    page: int
    method: str
    text: list[str]
    options: list[tuple[str, list[str]]] = field(default_factory=list)


def _drafts(pages: list[PageText], with_options: bool) -> list[_Draft]:
    drafts: list[_Draft] = []
    current: _Draft | None = None
    for page in pages:
        for line in page.text.splitlines():
            if not line.strip():
                continue
            start = QUESTION_START.match(line)
            if start and _may_start(current, int(start.group(1)), with_options):
                current = _Draft(int(start.group(1)), page.number, page.method, [start.group(2)])
                drafts.append(current)
                continue
            if current is None:
                continue
            option = OPTION_START.match(line) if with_options else None
            if option and option.group(1).upper() not in [label for label, _ in current.options]:
                current.options.append((option.group(1).upper(), [option.group(2) or ""]))
            elif current.options:
                current.options[-1][1].append(line)
            else:
                current.text.append(line)
    return drafts


def _may_start(current: _Draft | None, number: int, with_options: bool) -> bool:
    """Questions are numbered in sequence; statement lists ('1.', '2.') inside a question are not new questions."""
    if current is None:
        return True
    if number != current.number + 1:
        return False
    return bool(current.options) or not with_options


def _finish(draft: _Draft, prelims: bool) -> ParsedQuestion:
    block = "\n".join(draft.text)
    hindi, english = split_languages(block)
    options = []
    for label, lines in draft.options:
        option_hi, option_en = split_languages("\n".join(lines))
        options.append(ParsedOption(label, option_en, option_hi))
    marks = MARKS.search(block)
    words = WORDS.search(block)
    confidence = 1.0
    if draft.method == "OCR":
        confidence *= 0.7
    if prelims and len(options) != 4:
        confidence *= 0.5
    if hindi is None or english is None:
        confidence *= 0.6
    return ParsedQuestion(
        number=draft.number,
        page=draft.page,
        question_en=english,
        question_hi=hindi,
        options=options,
        marks=int(marks.group(1)) if marks and not prelims else None,
        word_limit=int(words.group(1)) if words and not prelims else None,
        method=draft.method,
        confidence=round(confidence, 2),
    )


def parse_prelims(pages: list[PageText]) -> list[ParsedQuestion]:
    return [_finish(d, True) for d in _drafts(pages, with_options=True)]


def parse_mains(pages: list[PageText]) -> list[ParsedQuestion]:
    return [_finish(d, False) for d in _drafts(pages, with_options=False)]
