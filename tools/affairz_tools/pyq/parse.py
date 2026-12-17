import re
from dataclasses import dataclass, field

from ..pdf.text import PageText
from .bilingual import split_languages

QUESTION_START = re.compile(r"^\s*(\d{1,3})[.)]\s+(.*)$")
# Option labels (a)-(e): "(a)", "a)" and OCR variants such as "(a}" or "[a)". Bare "A." is not an option (it
# starts rows of match-the-following tables).
OPTION_START = re.compile(r"^\s*[(\[{]?\s*([a-eA-E])\s*[)\]}]\s*(.*)$")
# OCR variants: the bracket read as a letter or bar ("jd)", "id)", "|a)"), a brace or a stray "j" ("c}", "dj)").
OPTION_START_OCR = re.compile(r"^\s*(?:[(\[{|!]?\s*[A-Za-z|!]{0,2}?)([a-e])\s*(?:[jJ]?[)\]}]|[jJ])(?:\s+(.*)|$)")
# A bracketed one- or two-character marker of any kind (OCR read "(b)" as "(6)" or "fe)").
OCR_BRACKET_ANY = re.compile(r"^\s*(?:[(\[{|!]\s*[0-9a-z|!]{0,2}\s*[)\]}jJ]|[0-9a-z]{1,2}[)\]}])\s+(.*)$")
# A marker glued to the code digits of a match-the-list row ("(b)2 4 1 3", "()2 4 3 1"): space it so it parses.
GLUED_CODE_ROW = re.compile(r"^(\s*[(\[{|!]?\s*[A-Za-z|!]{0,2}\s*[)\]}])(?=\d)")
CLEAN_OPTION = re.compile(r"^\s*[(\[{]\s*[a-eA-E]\s*[)\]}]")
INLINE_OPTION_OCR = re.compile(r"[\s_\u2014\u2013-]+(?:[A-Za-z|!(\[{]{0,3}?)([a-e])\s*(?:[jJ]?[)\]}]|[jJ])(?=\s|$)\s*")
INLINE_OPTION = re.compile(r"\s*[(\[{]\s*([a-eA-E])\s*[)\]}]\s*")
MULTISPACE = re.compile(r"[ \t]{2,}")
MARKS = re.compile(r"(\d+)\s*(?:marks|अंक)", re.IGNORECASE)
WORDS = re.compile(r"(\d+)\s*(?:words|शब्द)", re.IGNORECASE)

# Largest forward jump in question numbers accepted as "some numbers are missing".
MAX_GAP = 5
NO_OPTIONS_CONFIDENCE_CAP = 0.2
OPTION_COUNTS = (4, 5)  # UPPSC prints (a)-(d), sometimes a fifth "not attempted" option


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
    warnings: list[str] = field(default_factory=list)


@dataclass
class _Draft:
    number: int
    page: int
    method: str
    text: list[str]
    ocr_confidence: float | None = None
    suspect: bool = False  # a numbered line sits inside option text: merged questions, unless the stem split explains it
    options: list[tuple[str, list[str]]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


ITEM = re.compile(r"(?:^|(?<=\s))(\d{1,2})\.\s+(?=\S)")


PAGE_NUMBER_LINE = re.compile(r"^[\W_]*\d{1,3}[\W_]*$")
LONE_NUMBER = re.compile(r"^\s*(\d{1,3})[.,]\s*$")  # a question number OCR left on a line of its own
OCR_ONE = re.compile(r"^\s*[lI|]\.\s+\S")  # OCR reads the item number 1 as 'l.' or 'I.'


def _items(line: str) -> list[int]:
    """Numbers of the statement-list items on a line: '1. a  2. b' holds items 1 and 2."""
    items = [int(m.group(1)) for m in ITEM.finditer(line)]
    return ([1] + items) if OCR_ONE.match(line) else items


def _has_numbered_line(lines: list[str], number: int) -> bool:
    return any(number in _items(line) for line in lines)


MISPARSED = "possible merged or misparsed text"


def _warn_misparsed(draft: "_Draft") -> None:
    message = f"Q{draft.number}: {MISPARSED}"
    if message not in draft.warnings:
        draft.warnings.append(message)


def _breaks_statement_list(text_lines: list[str], number: int) -> bool:
    """True when 'N.' is not the next item of the numbered statement list in this question's text (lists start at 1)."""
    numbers = [n for line in text_lines[1:] for n in _items(line)]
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
    # A statement list can only continue while the question has no options yet.
    continues_list = not current.options and _has_numbered_line(current.text, number - 1) and not _has_numbered_line(current.text, number)
    return not continues_list


def _split_inline(label: str, rest: str, used: set[str], lower: bool = True, ocr: bool = False) -> list[tuple[str, str]]:
    """Split 'text (b) text (c) text' into labelled options when a line holds two or more.

    A marker splits only when its label is not already used by this question, so '(A)' inside assertion-reason
    text or a repeated label never splits. Lines like '(a) .. (c) ..' / '(b) .. (d) ..' (column-major) work too.
    """
    pieces: list[tuple[str, str]] = []
    taken = set(used) | {label}
    cursor = 0
    for marker in (INLINE_OPTION_OCR if ocr else INLINE_OPTION).finditer(rest):
        found = marker.group(1).upper()
        if ocr:
            expected = chr(ord(label) + 1)
            if found != expected:
                # OCR noise: only the next label in sequence splits, but a clean "(a)" that repeats a label
                # already used is a misread of the expected one ("(d)" read as "(a)").
                if not (found in taken and expected <= "D" and CLEAN_OPTION.match(marker.group(0).lstrip(" _\u2014\u2013-"))):
                    continue
                found = expected
        if marker.group(1).islower() == lower and found not in taken:
            pieces.append((label, rest[cursor : marker.start()].strip()))
            label, cursor = found, marker.end()
            taken.add(found)
    pieces.append((label, rest[cursor:].strip()))
    return pieces


def _stem_split(draft: "_Draft") -> tuple[int, list[str]] | None:
    """Where an unnumbered next question's stem starts inside the last option's text, or None.

    The last option keeps its first line and any lowercase-initial continuation lines (a wrapped option); the
    rest is the stem.
    """
    lines = draft.options[-1][1]
    keep = 1
    while keep < len(lines) and lines[keep][:1].islower():
        keep += 1
    return None if keep >= len(lines) else (keep, lines[keep:])


def _split_off_stem(draft: "_Draft") -> list[str] | None:
    """Take the unnumbered next question's stem out of the last option's text (None when there is none)."""
    split = _stem_split(draft)
    if split is None:
        return None
    keep, stem = split
    label, lines = draft.options[-1]
    draft.options[-1] = (label, lines[:keep])
    draft.suspect = False  # numbered lines in the leftover text belong to the next question's statements
    return stem


def _drafts(pages: list[PageText], with_options: bool) -> list[_Draft]:
    drafts: list[_Draft] = []
    current: _Draft | None = None
    # Options are printed as (a)-(d) or (A)-(D), not both: wrapped assertion-reason text can start a line with
    # "(A) and (R) ...", which must not be read as option A when the paper's options are lowercase.
    markers = [m.group(1) for page in pages for line in page.text.splitlines() if (m := (OPTION_START_OCR if page.method == "OCR" else OPTION_START).match(line))]
    lower = sum(1 for m in markers if m.islower()) >= sum(1 for m in markers if m.isupper())
    for page in pages:
        page_lines = page.text.splitlines()
        while page_lines and not page_lines[-1].strip():
            page_lines.pop()
        if page_lines and PAGE_NUMBER_LINE.match(page_lines[-1]):
            page_lines.pop()  # a page number at the foot of the page is not part of the last option
        for raw in page_lines:
            line = MULTISPACE.sub("  ", raw.replace("\t", "  ")).rstrip()
            if not line.strip():
                continue
            if page.method == "OCR":
                line = GLUED_CODE_ROW.sub(r"\1 ", line)
                if (lead := CLEAN_OPTION.match(line)) and "(J)" in line:
                    # A pen stroke beside "(d)" reads as "(J)": on a line led by option (c) it is the next label.
                    line = line.replace("(J)", f"({chr(ord(lead.group(0).strip(' ([{)]}').lower()) + 1)})", 1)
            start = QUESTION_START.match(line)
            if start and int(start.group(1)) == 1 and drafts and all(d.page < page.number and len(d.options) < 2 for d in drafts):
                # Numbered instructions on an earlier (cover) page: the real paper starts here, at question 1.
                drafts.clear()
                current = None
            if start and _is_question_start(current, int(start.group(1)), start.group(2)):
                number = int(start.group(1))
                current = _Draft(number, page.number, page.method, [start.group(2)], page.ocr_confidence)
                expected = drafts[-1].number + 1 if drafts else 1
                if number != expected:
                    current.warnings.append(f"Q{number}: numbering gap: expected {expected} found {number}")
                drafts.append(current)
                continue
            if current is None:
                continue
            option = (OPTION_START_OCR if page.method == "OCR" else OPTION_START).match(line) if with_options else None
            if option and option.group(1).islower() != lower:
                option = None
            if option and page.method == "OCR" and not CLEAN_OPTION.match(line):
                # A noisy marker ("jd)", "hyd)", "c}") counts only as the next label in sequence.
                used = [label for label, _ in current.options] if current else []
                if option.group(1).upper() != (chr(ord(max(used)) + 1) if used else "A"):
                    option = None
            if page.method == "OCR" and with_options and 0 < len(current.options) < 4:
                # OCR misreads option markers ("(6)" for "(b)", "(a)" for "(d)"): a marker out of sequence in an
                # option block that is still short is taken as the next label.
                used = [label for label, _ in current.options]
                expected = chr(ord(max(used)) + 1).lower()
                fresh_question = option and option.group(1).upper() == "A" and len(used) >= 2 and _stem_split(current) is not None
                repaired = None
                if option is None and (m := OCR_BRACKET_ANY.match(line)):
                    repaired = f"({expected}) {m.group(1)}"
                elif option and option.group(1).upper() in used and not fresh_question:
                    repaired = f"({expected}) {option.group(2) or ''}"
                if repaired:
                    line = repaired
                    option = OPTION_START.match(line)
            if option and option.group(1).upper() == "A" and len(current.options) >= 2 and (stem := _split_off_stem(current)) is not None:
                # Option (a) again after a full option list: a question whose number was not read (a
                # misprint, or lost to OCR) starts here. Keep its text, with a warning, rather than merge it.
                number, read = current.number + 1, False
                for i, stem_line in enumerate(stem):  # the number can survive on a line of its own, out of place
                    lone = LONE_NUMBER.match(stem_line)
                    if lone and current.number < int(lone.group(1)) <= current.number + MAX_GAP:
                        number, read = int(lone.group(1)), True
                        stem = stem[:i] + stem[i + 1 :]
                        break
                previous = current.number
                current = _Draft(number, page.number, page.method, stem, ocr_confidence=page.ocr_confidence)
                if not read:
                    current.warnings.append(f"Q{number}: question number not read; inferred from the order (check the paper)")
                elif number != previous + 1:
                    current.warnings.append(f"Q{number}: numbering gap: expected {previous + 1} found {number}")
                drafts.append(current)
            if option and option.group(1).upper() not in [label for label, _ in current.options]:
                for label, text in _split_inline(option.group(1).upper(), option.group(2) or "", {l for l, _ in current.options}, lower, page.method == "OCR"):
                    if label in [l for l, _ in current.options]:
                        _warn_misparsed(current)
                    else:
                        current.options.append((label, [text]))
                continue
            if option:  # an option label repeats: a question's options were folded into this one
                _warn_misparsed(current)
            if current.options:
                if start:  # a numbered line that did not start a question, inside option text
                    current.suspect = True
                current.options[-1][1].append(line)
            else:
                if start and _breaks_statement_list(current.text, int(start.group(1))):
                    _warn_misparsed(current)
                current.text.append(line)
    return _drop_cover(drafts) if with_options else drafts


def _drop_cover(drafts: list[_Draft]) -> list[_Draft]:
    """Drop 'questions' found on pages before the first page that has a real option block (cover instructions)."""
    first_real = next((d.page for d in drafts if len(d.options) >= 2), None)
    if first_real is None:
        return drafts
    kept = [d for d in drafts if d.page >= first_real or len(d.options) >= 2]
    if kept and len(kept) < len(drafts):
        first = kept[0]
        first.warnings = [w for w in first.warnings if "numbering gap" not in w]
        if first.number != 1:
            first.warnings.append(f"Q{first.number}: numbering gap: expected 1 found {first.number}")
    return kept


def _finish(draft: _Draft, prelims: bool, english_only: bool = False) -> ParsedQuestion:
    block = "\n".join(draft.text)
    hindi, english = split_languages(block)
    options = []
    for label, lines in sorted(draft.options, key=lambda o: o[0]):
        option_hi, option_en = split_languages("\n".join(lines))
        options.append(ParsedOption(label, option_en, option_hi))
    marks = MARKS.search(block)
    words = WORDS.search(block)
    warnings = list(draft.warnings)
    if draft.suspect and f"Q{draft.number}: {MISPARSED}" not in warnings:
        warnings.append(f"Q{draft.number}: {MISPARSED}")
    confidence = 1.0
    if draft.method == "OCR":
        confidence *= draft.ocr_confidence if draft.ocr_confidence is not None else 0.7
    if prelims and len(options) not in OPTION_COUNTS:
        confidence *= 0.5
    if english is None or (hindi is None and not english_only):
        confidence *= 0.6
    blank = [o.label for o in options if not (o.text_en or o.text_hi)]
    if prelims and options and blank:
        warnings.append(f"Q{draft.number}: option text is empty for {', '.join(blank)} (formula, image or table cell?); check the paper")
    if prelims and not options:
        confidence = min(confidence, NO_OPTIONS_CONFIDENCE_CAP)
        warnings.append(f"Q{draft.number}: no options parsed (placeholder option labels A-D added; fill in the option text)")
    elif prelims and len(options) not in OPTION_COUNTS:
        note = " (placeholder option labels added; fill in the option text)" if len(options) < 2 else ""
        warnings.append(f"Q{draft.number}: expected 4 or 5 options, found {len(options)}{note}")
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


def merge_hindi(questions: list[ParsedQuestion], hindi: list[ParsedQuestion]) -> None:
    """Attach Hindi text parsed from a separate Hindi column to the English questions with the same number."""
    by_number = {q.number: q for q in hindi}
    for q in questions:
        h = by_number.get(q.number)
        if h is None:
            continue
        q.question_hi = h.question_hi or h.question_en
        labels = {o.label: o for o in h.options}
        for option in q.options:
            match = labels.get(option.label)
            if match:
                option.text_hi = match.text_hi or match.text_en


def parse_prelims(pages: list[PageText], english_only: bool = False) -> list[ParsedQuestion]:
    """Parse Prelims questions. english_only skips the missing-Hindi confidence penalty (English-column extraction)."""
    questions = [_finish(d, True, english_only or any(p.hindi_text for p in pages)) for d in _drafts(pages, with_options=True)]
    hindi_pages = [PageText(p.number, p.hindi_text, p.method) for p in pages if p.hindi_text]
    if hindi_pages:
        merge_hindi(questions, [_finish(d, True, True) for d in _drafts(hindi_pages, with_options=True)])
    return questions


def parse_mains(pages: list[PageText], english_only: bool = False) -> list[ParsedQuestion]:
    return [_finish(d, False, english_only) for d in _drafts(pages, with_options=False)]
