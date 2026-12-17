"""Split a monthly current-affairs magazine (text from pdftotext -layout) into its numbered news items.

The text only feeds the local drafting step. It is never stored in the app or shown to students.
"""
import re
import subprocess
from pathlib import Path

HEADING = re.compile(r"^\s{0,12}(\d{1,2}(?:\.\d{1,2}){0,2})\.?\s+(\S.{2,160}?)\s*$")
NOISE = re.compile(r"(visionias\.in|AHMEDABAD\s*\|\s*BENGALURU|^\s*\d{8,}\s*$|^\s*\d{1,3}\s*$)", re.I)
MIN_BODY_CHARS = 300


def pdf_text(path: Path) -> str:
    return subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True, check=True).stdout


def _key(number: str) -> tuple[int, ...]:
    return tuple(int(part) for part in number.split("."))


def _follows(last: tuple[int, ...], number: tuple[int, ...]) -> bool:
    """True if `number` is the next heading after `last` in a 1 / 1.1 / 1.1.1 outline."""
    if not last:
        return number == (1,)
    options = {last[:-1] + (last[-1] + 1,), last + (1,)}
    if len(last) == 1:
        options.add(last + (1, 1))  # a chapter whose first item has no parent heading of its own
    if len(last) == 3:
        options.add(last[:1] + (last[1] + 1,))
    if len(last) >= 2:
        options.add((last[0] + 1,))
    return number in options


def _clean(lines: list[str]) -> str:
    kept = [line.rstrip() for line in lines if not NOISE.search(line)]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(kept)).strip()


def split_magazine(text: str) -> list[dict]:
    """Numbered items in order: {number, title, section, text}. Parent headings with almost no text of their own are dropped."""
    lines = text.splitlines()
    start = next((i for i, line in enumerate(lines) if re.search(r"table of contents", line, re.I)), 0)
    body = lines[start + 1:]
    marks: list[tuple[int, str, str]] = []
    last: tuple[int, ...] = ()
    in_body = False
    for index, line in enumerate(body):
        found = HEADING.match(line)
        if not found or "____" in line or re.search(r"\.{4,}", line):
            continue
        # Numbered rows inside table columns ("2. Power Sector      •  Pursue ...") are not headings.
        if "•" in found.group(2) or (re.search(r"\S\s{4,}\S", found.group(2)) and any(char.islower() for char in found.group(2))):
            continue
        number = _key(found.group(1))
        if not in_body:
            # The table of contents repeats the outline with leaders; the body begins at the first heading that has text under it.
            if number != (1,) and number != (1, 1):
                continue
            in_body = True
        if _follows(last, number):
            marks.append((index, found.group(1), found.group(2)))
            last = number
    items: list[dict] = []
    section = ""
    for position, (index, number, title) in enumerate(marks):
        end = marks[position + 1][0] if position + 1 < len(marks) else len(body)
        if "." not in number:
            section = title.title()
        text_block = _clean(body[index + 1:end])
        if "." in number and len(text_block) >= MIN_BODY_CHARS:
            items.append({"number": number, "title": title.strip(" _."), "section": section, "text": text_block})
    return items
