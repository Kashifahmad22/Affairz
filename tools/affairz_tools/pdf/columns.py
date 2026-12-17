"""Two-column (bilingual) page handling for text-layer PDFs.

Official UPPSC papers print Hindi and English side by side. Reading the page in one pass interleaves the
columns, so this module finds the gutter from word positions (poppler's `pdftotext -bbox`), re-reads each
column on its own, decides which column is English from the words themselves, and recognises Hindi that
sits in a legacy (non-Unicode, Kruti-Dev style) font, which extracts as Latin-looking garbage and must not
be imported as text.
"""
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

COLUMN_MODES = ("auto", "left", "right")

# Gutter search: a gap in the central band of the page, wide enough that it is not a word space.
GUTTER_BAND = (0.30, 0.70)
MIN_GUTTER_WIDTH = 6.0  # points
MIN_SIDE_SHARE = 0.20  # each column holds at least this share of the page's words
MIN_WORDS = 30
MAX_CROSSING_SHARE = 0.03  # words that straddle the gutter (a full-width title line) ...
MAX_CROSSING_WORDS = 2  # ... but never more than this many

_WORD = re.compile(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>')
_PAGE = re.compile(r'<page width="([\d.]+)" height="([\d.]+)">')

ENGLISH_STOPWORDS = frozenset(
    "the of and to in is are was were be been by for with as on at from that this which following what who whom "
    "has have had not or an a it its their they these those following correct statements statement consider "
    "select answer code given below only both neither none above match list codes".split()
)
# Glyphs that legacy Hindi fonts map onto Latin-1 / Windows-1252 positions and that real English never uses.
LEGACY_SIGNATURE = frozenset("ªØçµèÑÙ¶¸•ÃÚÈÕÔÓòóôõö÷ø")
_TOKEN = re.compile(r"[A-Za-z]+")


class PopplerMissing(RuntimeError):
    """pdftotext (poppler-utils) is not installed."""


@dataclass(frozen=True)
class Word:
    x0: float
    y0: float
    x1: float
    y1: float
    text: str


@dataclass(frozen=True)
class PageWords:
    width: float
    height: float
    words: list[Word]


def _run(args: list[str]) -> str:
    try:
        result = subprocess.run(["pdftotext", *args], capture_output=True, check=True, timeout=120)
    except FileNotFoundError as error:
        raise PopplerMissing("pdftotext not found on PATH (install poppler-utils)") from error
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
        raise RuntimeError(f"pdftotext failed: {type(error).__name__}") from None
    return result.stdout.decode("utf-8", errors="replace")


def read_page_words(pdf: Path) -> list[PageWords]:
    """Word boxes for every page, in points."""
    xml = _run(["-bbox", str(pdf), "-"])
    pages: list[PageWords] = []
    for chunk in xml.split("<page ")[1:]:
        head = _PAGE.match("<page " + chunk)
        if not head:
            continue
        words = [
            Word(float(m.group(1)), float(m.group(2)), float(m.group(3)), float(m.group(4)), m.group(5))
            for m in _WORD.finditer(chunk)
            if m.group(5).strip()  # tab runs in tables come out as blank "words" that would fill the gutter
        ]
        pages.append(PageWords(float(head.group(1)), float(head.group(2)), words))
    return pages


def find_gutter(words: list[Word], width: float) -> tuple[float, float] | None:
    """(start, end) x of the gutter between two text columns, or None when the page is not two-column.

    The gutter is the widest vertical strip in the central band that (almost) no word crosses: a sweep over
    the band counts the words covering each position, and a strip qualifies when at most a few words (a
    full-width title line) cover it. Both sides must hold a real share of the words, which rejects cover
    pages and single-column pages with a ragged middle.
    """
    if len(words) < MIN_WORDS:
        return None
    step = 0.5
    lo, hi = width * GUTTER_BAND[0], width * GUTTER_BAND[1]
    cells = int((hi - lo) / step) + 1
    cover = [0] * (cells + 1)
    for w in words:
        a = max(int((w.x0 - lo) / step), 0)
        b = min(int((w.x1 - lo) / step), cells - 1)
        if w.x1 >= lo and w.x0 <= hi and b >= a:
            cover[a] += 1
            cover[b + 1] -= 1
    best = None
    # Strictly empty strips first (exact cut between ragged columns); a few straddling words (a full-width
    # title line) are tolerated only when no strictly empty strip is wide enough.
    for tolerance in (0, min(MAX_CROSSING_SHARE * len(words), MAX_CROSSING_WORDS)):
        best, run_start, count = None, None, 0
        for i in range(cells + 1):
            count += cover[i] if i < len(cover) else 0
            free = i < cells and count <= tolerance
            if free and run_start is None:
                run_start = i
            if not free and run_start is not None:
                if best is None or i - run_start > best[1] - best[0]:
                    best = (run_start, i)
                run_start = None
        if best is not None and (best[1] - best[0]) * step >= MIN_GUTTER_WIDTH:
            break
        best = None
    if best is None:
        return None
    start, end = lo + best[0] * step, lo + best[1] * step
    middle = (start + end) / 2
    left_words = sum(1 for w in words if (w.x0 + w.x1) / 2 < middle)
    if min(left_words, len(words) - left_words) < MIN_SIDE_SHARE * len(words):
        return None
    return start, end


def english_share(text: str) -> float:
    """Share of word tokens that are common English function words. Legacy Hindi scores near zero."""
    tokens = [t.lower() for t in _TOKEN.findall(text)]
    if not tokens:
        return 0.0
    return sum(1 for t in tokens if t in ENGLISH_STOPWORDS) / len(tokens)


def has_devanagari(text: str) -> bool:
    return any("ऀ" <= c <= "ॿ" for c in text)


def devanagari_share(text: str) -> float:
    """Share of letters that are Devanagari (a Unicode Hindi column is mostly Devanagari)."""
    letters = [c for c in text if c.isalpha() or "ऀ" <= c <= "ॿ"]
    return sum(1 for c in letters if "ऀ" <= c <= "ॿ") / len(letters) if letters else 0.0


REAL_HINDI_SHARE = 0.5


def is_unicode_hindi(text: str) -> bool:
    """True for a real Unicode Hindi column. A few Devanagari words (a watermark) do not make one."""
    return devanagari_share(text) >= REAL_HINDI_SHARE


def looks_legacy_hindi(text: str) -> bool:
    """True for text from a legacy Hindi font: letters but (almost) no Devanagari, few English function words.

    Such text reads like `dk;ZØe izfr:Ik`: Latin letters mixed with punctuation inside words and glyphs
    (ª Ø ç µ è ...) at Latin-1 positions. A stray Devanagari watermark ("दृष्टि Vision") does not hide it.
    """
    letters = [c for c in text if c.isalpha()]
    if len(letters) < 40 or is_unicode_hindi(text):
        return False
    signature = sum(1 for c in text if c in LEGACY_SIGNATURE)
    odd_words = sum(1 for w in text.split() if re.search(r"[A-Za-z][;\"'@\[\]{}|^`~=<>][A-Za-z]", w))
    words = max(len(text.split()), 1)
    return english_share(text) < 0.08 and (signature >= 3 or odd_words / words > 0.05)


def crop_text(pdf: Path, number: int, x0: float, x1: float, y1: float | None, height: float) -> str:
    """Layout-preserving text of one column of a page (poppler crop, in points)."""
    args = ["-f", str(number), "-l", str(number), "-layout", "-x", str(int(x0)), "-y", "0", "-W", str(int(x1 - x0) + 1), "-H", str(int(y1 if y1 else height) + 1), str(pdf), "-"]
    return _run(args)


_FOOTER_BAND = 0.85
_LONE_PAGE_NUMBER = re.compile(r"^\d{1,3}$")


def footer_cut(words: list[Word], height: float) -> float | None:
    """Top of a lone page number in the bottom band (so it is not read as part of the last question)."""
    if not words:
        return None
    bottom = max(w.y0 for w in words)
    last_line = [w for w in words if bottom - w.y0 < 3]
    if bottom > height * _FOOTER_BAND and len(last_line) == 1 and _LONE_PAGE_NUMBER.match(last_line[0].text):
        return bottom - 1
    return None


_SPACED = re.compile(r"(?<![A-Za-z])(?:[A-Za-z] ){4,}[A-Za-z](?![A-Za-z])")


def despace(text: str) -> str:
    """Join letter-spaced words ('I n t e r n a t i o n a l'), a justification artefact of some PDFs.

    Only runs of five or more single letters that include a lowercase letter are joined, so code headers
    such as 'A B C D' stay as they are.
    """
    def join(match: re.Match) -> str:
        run = match.group(0)
        letters = run.replace(" ", "")
        return letters if any(c.islower() for c in letters) else run

    return _SPACED.sub(join, text)
