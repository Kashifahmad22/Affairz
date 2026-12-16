import re
from dataclasses import dataclass, field

from ..pdf.text import PageText
from .bilingual import split_languages

QUESTION_START = re.compile(r"^\s*(\d{1,3})[.)]\s+(.*)$")
OPTION_START = re.compile(r"^\s*\(?([a-dA-D])[.)](?:\s+(.*))?$")
MARKS = re.compile(r"(\d+)\s*(?:marks|अंक)", re.IGNORECASE)
WORDS = re.compile(r"(\d+)\s*(?:words|शब्द)", re.IGNORECASE)

# Largest forward jump in question numbers accepted as "some numbers are missing".
MAX_GAP = 5
NO_OPTIONS_CONFIDENCE_CAP = 0.2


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
    confidence: float | None = 1.0
    answer: str | None = None  # only set from AI extraction when the page itself printed the answer
    warnings: list[str] = field(default_factory=list)


@dataclass
class _Draft:
    number: int
    page: int
    method: str
    text: list[str]
    options: list[tuple[str, list[str]]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def _has_numbered_line(lines: list[str], number: int) -> bool:
    return any((m := QUESTION_START.match(line)) and int(m.group(1)) == number for line in lines)


MISPARSED = "possible merged or misparsed text"


def _warn_misparsed(draft: "_Draft") -> None:
    message = f"Q{draft.number}: {MISPARSED}"
    if message not in draft.warnings:
        draft.warnings.append(message)


def _breaks_statement_list(text_lines: list[str], number: int) -> bool:
    """True when 'N.' is not the next item of the numbered statement list in this question's text (lists start at 1)."""
    numbers = [int(m.group(1)) for line in text_lines[1:] if (m := QUESTION_START.match(line))]
    return number != (numbers[-1] + 1 if numbers else 1)


def _is_question_start(current: _Draft | None, number: int, text: str) -> bool:
    """Decide whether a 'N. text' line begins a new question.

    Heuristic: the line needs real text (a letter), and N must be greater than the current
    question's number by at most MAX_GAP, so a missing or garbled number or a question without
    options does not swallow later questions (gaps are reported as warnings). A line is a
    statement-list item, not a question, when the current question's text already holds item
    N-1 but not yet item N ('1.' then '2.'); a repeated N means the list ended. Stray 'N.' lines elsewhere in option text can still be misread;
    the numbering-gap warning is what surfaces that.
    """
    if not any(c.isalpha() for c in text):
        return False
    if current is None:
        return True
    if not current.number < number <= current.number + MAX_GAP:
        return False
    continues_list = _has_numbered_line(current.text, number - 1) and not _has_numbered_line(current.text, number)
    return not continues_list


def _drafts(pages: list[PageText], with_options: bool) -> list[_Draft]:
    drafts: list[_Draft] = []
    current: _Draft | None = None
    for page in pages:
        for line in page.text.splitlines():
            if not line.strip():
                continue
            start = QUESTION_START.match(line)
            if start and _is_question_start(current, int(start.group(1)), start.group(2)):
                number = int(start.group(1))
                current = _Draft(number, page.number, page.method, [start.group(2)])
                expected = drafts[-1].number + 1 if drafts else 1
                if number != expected:
                    current.warnings.append(f"Q{number}: numbering gap: expected {expected} found {number}")
                drafts.append(current)
                continue
            if current is None:
                continue
            option = OPTION_START.match(line) if with_options else None
            if option and option.group(1).upper() not in [label for label, _ in current.options]:
                current.options.append((option.group(1).upper(), [option.group(2) or ""]))
                continue
            if option:  # an option label repeats: a question's options were folded into this one
                _warn_misparsed(current)
            if current.options:
                if start:  # a numbered line that did not start a question, inside option text
                    _warn_misparsed(current)
                current.options[-1][1].append(line)
            else:
                if start and _breaks_statement_list(current.text, int(start.group(1))):
                    _warn_misparsed(current)
                current.text.append(line)
    return drafts


def _finish(draft: _Draft, prelims: bool) -> ParsedQuestion:
    block = "\n".join(draft.text)
    hindi, english = split_languages(block)
    options = []
    for label, lines in draft.options:
        option_hi, option_en = split_languages("\n".join(lines))
        options.append(ParsedOption(label, option_en, option_hi))
    marks = MARKS.search(block)
    words = WORDS.search(block)
    warnings = list(draft.warnings)
    confidence = 1.0
    if draft.method == "OCR":
        confidence *= 0.7
    if prelims and len(options) != 4:
        confidence *= 0.5
    if hindi is None or english is None:
        confidence *= 0.6
    if prelims and not options:
        confidence = min(confidence, NO_OPTIONS_CONFIDENCE_CAP)
        warnings.append(f"Q{draft.number}: no options parsed (placeholder option labels A-D added; fill in the option text)")
    elif prelims and len(options) != 4:
        note = " (placeholder option labels added; fill in the option text)" if len(options) < 2 else ""
        warnings.append(f"Q{draft.number}: expected 4 options, found {len(options)}{note}")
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
        warnings=warnings,
    )


def parse_prelims(pages: list[PageText]) -> list[ParsedQuestion]:
    return [_finish(d, True) for d in _drafts(pages, with_options=True)]


def parse_mains(pages: list[PageText]) -> list[ParsedQuestion]:
    return [_finish(d, False) for d in _drafts(pages, with_options=False)]
