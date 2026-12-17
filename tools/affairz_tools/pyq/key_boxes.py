"""Read the commission's own answer display from a key-booklet scan.

POLICY EXCEPTION. The toolkit never reads hand marks as answers. This module is the one deliberate, narrow
exception: the commission's published key booklet shows the correct option of every question inside a drawn
rectangle (in both the English and the Hindi column). It is called only by the explicit command
`affairz pyq read-key-boxes`, only on commission key scans supplied by the owner, and never by `extract`.
Its output is always a CSV for human review; where the two columns disagree, no box is found or several are
found, the answer is left empty and a note says why. A letter is never guessed.

Method. The scan is levelled and OCR'd (English column with `eng`, Hindi column with `hin+eng`, whose Latin
option markers and digits are all that is used). Every word OCR found is painted out of the ink map, so what
is left is mostly the pen. For each option (a)-(d) of each question, the pen is looked for along a rectangle
just outside the option's text: a top and a bottom edge (searched with a small tilt), a left and a right edge.
An option is boxed when all four edges carry pen; the weakest edge is the option's score.
"""

import os
import re
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path

LETTERS = "ABCD"
EXPECTED_QUESTIONS = 150
_REF_DPI = 300  # all pixel thresholds below are written for 300 ppi and scaled
BOX_MIN = 0.6  # weakest-edge coverage for an option to count as boxed
BOX_MARGIN = 0.12  # a boxed option must beat the next one by this much, else both are reported (and the answer left empty)
_OPTION = re.compile(r"^[lI|_'`\".,:;]*[\(\[\{]\s*([a-dA-D@©€])\s*[\)\]\}]?[|_'`\".,:;]*$|^[lI|_'`\".,:;]*([a-dA-D@©€])\s*[\)\]\}][|_'`\".,:;]*$|^([©€@])$")
_OPTION_FIX = {"@": "A", "©": "C", "€": "C"}
_QNUM = re.compile(r"^[|\[\(]?(\d{1,3})\s*[.,…]{0,3}$")


@dataclass(frozen=True)
class Word:
    text: str
    x0: int
    y0: int
    x1: int
    y1: int
    conf: float

    @property
    def cx(self) -> float:
        return (self.x0 + self.x1) / 2

    @property
    def cy(self) -> float:
        return (self.y0 + self.y1) / 2

    @property
    def h(self) -> int:
        return self.y1 - self.y0


@dataclass
class KeyRow:
    number: int
    answer: str = ""
    note: str = ""
    status: str = ""  # confident | one-column | blank
    english_letters: list[str] = field(default_factory=list)
    hindi_letters: list[str] = field(default_factory=list)
    page: int = 0
    stem: str = ""
    options: dict[str, str] = field(default_factory=dict)


# ----------------------------------------------------------------------------------------- pen ink


def ink_mask(gray):
    """Boolean ink map: darker than half the paper's brightness (own copy, so OCR clean-up changes elsewhere cannot move it)."""
    import numpy as np

    a = np.asarray(gray)
    level = min(max(float(np.percentile(a, 50)) * 0.5, 60.0), 140.0)
    return a < level


def pen_mask(gray, words: list[Word], dpi: int = _REF_DPI, divider: int | None = None):
    """Ink with every OCR'd word painted out, thickened so a wobbly pen line is one connected band.

    The dotted rule above the page number is erased too: it would otherwise pass for the bottom of a box.
    (The printed column divider is kept: boxes often run up to it, and the weakest-edge rule bounds its effect.)
    """
    import numpy as np
    from PIL import Image, ImageFilter

    s = dpi / _REF_DPI
    ink = ink_mask(gray)
    pad = max(int(2 * s), 1)
    markers = {id(w) for _, w in _option_markers(words)}  # the option letters stay: a box's left side runs through the bracket
    for w in words:
        if id(w) in markers or w.conf < 30 or not re.search(r"\w", w.text) or (w.x1 - w.x0) > 45 * len(w.text) * s:
            continue
        trim = int(0.12 * w.h)  # keep the top and bottom fringe, where a pen line crossing the word shows
        ink[max(w.y0 + trim, 0) : max(w.y1 - trim, w.y0 + trim + 1), max(w.x0 - pad, 0) : w.x1 + pad] = False
    wide = ink.sum(axis=1) > 0.7 * ink.shape[1]  # a rule across (nearly) the whole page, not a box edge
    for y in np.nonzero(wide)[0]:
        ink[max(y - int(4 * s), 0) : y + int(5 * s), :] = False
    k = max(int(7 * s) | 1, 3)
    return np.asarray(Image.fromarray((ink * 255).astype("uint8")).filter(ImageFilter.MaxFilter(k))) > 0


# ----------------------------------------------------------------------------------------- OCR helpers


def _tsv_words(image, lang: str = "eng", psm: int = 4) -> list[Word]:
    import pytesseract

    os.environ.setdefault("OMP_THREAD_LIMIT", "1")
    data = pytesseract.image_to_data(image, lang=lang, config=f"--psm {psm}", output_type=pytesseract.Output.DICT)
    words = []
    for i, text in enumerate(data["text"]):
        text = text.strip()
        if text and float(data["conf"][i]) >= 0:
            words.append(Word(text, data["left"][i], data["top"][i], data["left"][i] + data["width"][i], data["top"][i] + data["height"][i], float(data["conf"][i])))
    return words


def find_divider(gray, dpi: int = _REF_DPI) -> int:
    """x of the printed vertical rule between the two columns (the page middle when none is found)."""
    import numpy as np

    ink = ink_mask(gray)
    h, w = ink.shape
    lo, hi = int(w * 0.4), int(w * 0.6)
    band = ink[int(h * 0.1) : int(h * 0.9), lo:hi]
    scores = []
    for x in range(band.shape[1]):
        col = band[:, x]
        d = np.diff(np.concatenate([[0], col.astype(np.int8), [0]]))
        starts, ends = np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]
        scores.append(int((ends - starts).max()) if len(starts) else 0)
    scores = np.asarray(scores)
    if scores.max() < band.shape[0] * 0.4:
        return w // 2
    peak = np.nonzero(scores >= scores.max() * 0.7)[0]
    return int(lo + peak.mean())


def _question_markers(words: list[Word], col_x0: float, col_w: float, height: float) -> list[tuple[Word, int | None]]:
    """Words that look like a question number at the left margin, followed by text on the same line: (word, number read)."""
    cands = []
    for w in words:
        if not (_QNUM.match(w.text) and w.h >= 10 and w.y0 > 0.07 * height):
            continue
        if any(o is not w and o.x0 > w.x1 and abs(o.cy - w.cy) < 0.6 * w.h and o.x0 - w.x1 < 0.25 * col_w and re.search(r"\w", o.text) for o in words):
            cands.append(w)
    if not cands:
        return []
    left = min(w.x0 for w in cands)
    return [(w, int(_QNUM.match(w.text).group(1))) for w in sorted(cands, key=lambda w: w.y0) if w.x0 <= left + 0.05 * col_w]


def _option_markers(words: list[Word]) -> list[tuple[str, Word]]:
    out = []
    for w in words:
        m = _OPTION.match(w.text)
        if m and w.h >= 8:
            raw = next(g for g in m.groups() if g)
            out.append((_OPTION_FIX.get(raw, raw.upper()), w))
    return out


def _join(words: list[Word]) -> str:
    """Words in reading order as one line of text (rows by vertical centre)."""
    if not words:
        return ""
    rows: list[list[Word]] = []
    for w in sorted(words, key=lambda w: w.cy):
        if rows and abs(w.cy - rows[-1][0].cy) <= 0.6 * max(w.h, rows[-1][0].h):
            rows[-1].append(w)
        else:
            rows.append([w])
    return " ".join(" ".join(x.text for x in sorted(r, key=lambda x: x.x0)) for r in rows).strip()


# ----------------------------------------------------------------------------------------- option blocks


@dataclass
class Block:
    """The options of one question in one column: marker words and the words of each option."""

    markers: dict[str, Word]
    words: dict[str, list[Word]]

    @property
    def y0(self) -> float:
        return min(w.y0 for w in self.markers.values())

    def rect(self, letter: str) -> tuple[int, int, int, int]:
        ws = [self.markers[letter], *self.words.get(letter, [])]
        return min(w.x0 for w in ws), min(w.y0 for w in ws), max(w.x1 for w in ws), max(w.y1 for w in ws)

    def text(self) -> dict[str, str]:
        return {l: t for l in self.markers if (t := _join(self.words.get(l, [])))}


def _after(prev: Word, w: Word) -> bool:
    """w comes after prev in reading order of an option list (lower row, or the same row further right)."""
    return w.cy > prev.cy + 0.6 * prev.h or (abs(w.cy - prev.cy) <= 0.6 * prev.h and w.x0 > prev.x0)


def find_blocks(words: list[Word], extra_markers: list[Word] | None = None) -> list[Block]:
    """Groups of option markers (a)-(d) in order, each with the words of its options.

    A group needs at least (a) and (b). Options laid out two to a row (a b / c d) and options listed one
    under the other are both handled; the last option takes the following rows until a gap larger than a
    line (the next question's stem). A list-layout marker the OCR missed is replaced by a virtual one one
    row pitch below the previous marker, so that its option can still be tested for a box.
    `extra_markers` are marker words from a second OCR pass (used for the Hindi column, where the Hindi pass
    reads Latin option letters less reliably); they only add markers, never text.
    """
    marks = _option_markers(words)
    for letter, w in _option_markers(extra_markers or []):
        if not any(l == letter and abs(m.cx - w.cx) < 25 and abs(m.cy - w.cy) < 25 for l, m in marks):
            marks.append((letter, w))
    marks.sort(key=lambda m: (m[1].cy, m[1].x0))
    blocks: list[Block] = []
    used: set[int] = set()
    for letter, first in marks:
        if letter != "A" or id(first) in used:
            continue
        chain = {"A": first}
        tol = 45 * max(first.h, 30) / 45
        for want in LETTERS[1:]:
            prev = chain[LETTERS[len(chain) - 1]] if len(chain) == LETTERS.index(want) else None
            if prev is None:
                break
            grid = "B" in chain and abs(chain["B"].cy - first.cy) < 0.6 * first.h
            want_x = chain["B"].x0 if (want == "D" and grid) else first.x0
            if want == "B":
                cands = [w for l, w in marks if l == "B" and id(w) not in used and _after(prev, w) and w.cy - prev.cy < 6 * max(prev.h, 30) and (abs(w.x0 - first.x0) < tol or abs(w.cy - first.cy) < 0.6 * first.h)]
            else:
                cands = [w for l, w in marks if l == want and id(w) not in used and _after(prev, w) and w.cy - prev.cy < 6 * max(prev.h, 30) and abs(w.x0 - want_x) < tol]
            if cands:
                chain[want] = min(cands, key=lambda w: (round(w.cy / max(w.h, 1)), w.x0))
                continue
            real = [w for w in chain.values() if w.text != "?"]
            if grid and want in "CD":  # a marker of the second row the OCR missed: same row as its neighbour, or one row pitch down
                other = chain.get("D" if want == "C" else "C")
                y0 = other.y0 if other is not None and other.text != "?" else int(first.y0 + 1.45 * first.h * (1 if "C" not in chain else 1) + (chain["C"].y0 - first.y0 - 1.45 * first.h if "C" in chain else 0))
                chain[want] = Word("?", want_x, int(y0), want_x + (first.x1 - first.x0), int(y0 + first.h), 0.0)
                continue
            if not grid and len(real) >= 2 and abs(real[-1].cy - real[-2].cy) > 0.6 * real[-1].h:  # list layout: a pitch is known
                pitch = real[-1].cy - real[-2].cy
                chain[want] = Word("?", real[-1].x0, int(real[-1].y0 + pitch), real[-1].x1, int(real[-1].y1 + pitch), 0.0)
                continue
            break
        if len(chain) < 2:
            continue
        used.update(id(w) for w in chain.values() if w.text != "?")
        blocks.append(Block(chain, {}))
    bounds = [b.y0 for b in blocks[1:]] + [1e12]
    marker_ids = {id(w) for _, w in marks} | {id(w) for blk in blocks for w in blk.markers.values()}
    for block, limit in zip(blocks, bounds):
        a = block.markers["A"]
        last = max(block.markers.values(), key=lambda w: w.cy)
        start = a.cy - 0.5 * a.h
        pool = [w for w in words if id(w) not in marker_ids and re.search(r"\w", w.text) and start <= w.cy < limit - 0.5 * a.h]
        rows: list[list[Word]] = []
        for w in sorted(pool, key=lambda w: w.cy):
            if rows and abs(w.cy - rows[-1][0].cy) <= 0.6 * max(w.h, rows[-1][0].h):
                rows[-1].append(w)
            else:
                rows.append([w])
        kept: list[Word] = []
        prev_bottom = None
        for row in rows:
            top, bottom = min(w.y0 for w in row), max(w.y1 for w in row)
            row_h = max(w.h for w in row)
            after_last = row[0].cy > last.cy + 0.6 * last.h
            if after_last and (min(w.x0 for w in row) < a.x0 - 25 or (prev_bottom is not None and top - prev_bottom > 0.9 * row_h)):
                break  # the next question's number or the gap before its stem
            kept.extend(row)
            prev_bottom = bottom
        order = [l for l in LETTERS if l in block.markers]
        b = block.markers.get("B")
        grid = b is not None and abs(b.cy - a.cy) < 0.6 * a.h
        assigned: dict[str, list[Word]] = {l: [] for l in order}
        if grid:
            xb = b.x0 - 6
            row2 = block.markers["C"].cy - 0.5 * block.markers["C"].h if "C" in block.markers else None
            xd = block.markers["D"].x0 - 6 if "D" in block.markers else None
            for w in kept:
                if row2 is None or w.cy < row2:
                    assigned["A" if w.cx < xb else "B"].append(w)
                elif "C" in assigned and (xd is None or w.cx < xd):
                    assigned["C"].append(w)
                elif "D" in assigned:
                    assigned["D"].append(w)
        else:
            for w in kept:
                owner = order[0]
                for l in order:
                    if w.cy >= block.markers[l].cy - 0.5 * block.markers[l].h:
                        owner = l
                assigned[owner].append(w)
        block.words = assigned
    return blocks


def split_question(words: list[Word]) -> tuple[str, dict[str, str]]:
    """Stem and option texts of one question's English words (the number's own word excluded)."""
    blocks = find_blocks(words)
    if not blocks:
        return _join(words), {}
    block = blocks[0]
    a = block.markers["A"]
    marker_ids = {id(w) for w in block.markers.values()}
    stem = [w for w in words if w.cy < a.y0 - 0.3 * a.h and id(w) not in marker_ids]
    return _join(stem), block.text()


# ----------------------------------------------------------------------------------------- ring score


def _coverage(pen, xs, ys) -> float:
    import numpy as np

    h, w = pen.shape
    xi = np.clip(np.rint(xs).astype(int), 0, w - 1)
    yi = np.clip(np.rint(ys).astype(int), 0, h - 1)
    return float(pen[yi, xi].mean())


def _slanted_edge(pen, xa: float, xb: float, y_ref: float, offsets) -> float:
    """Best pen coverage of a nearly horizontal line from x=xa to x=xb whose two ends sit y_ref+offset."""
    import numpy as np

    n = max(int((xb - xa) / 4), 6)
    xs = np.linspace(xa, xb, n)
    best = 0.0
    for left in offsets:
        for right in offsets:
            best = max(best, _coverage(pen, xs, np.linspace(y_ref + left, y_ref + right, n)))
    return best


def _vertical_edge(pen, ya: float, yb: float, x_candidates, slants) -> float:
    import numpy as np

    n = max(int((yb - ya) / 4), 6)
    ys = np.linspace(ya, yb, n)
    best = 0.0
    for x in x_candidates:
        for sl in slants:
            best = max(best, _coverage(pen, np.linspace(x, x + sl, n), ys))
    return best


def ring_scores(pen, block: Block, col_right: float, dpi: int = _REF_DPI) -> dict[str, float]:
    """Per option, the weakest of its four edge coverages by pen (0..1)."""
    import numpy as np

    s = dpi / _REF_DPI
    out = {}
    for letter in block.markers:
        x0, y0, x1, y1 = block.rect(letter)
        if x1 - x0 < 20 * s or y1 - y0 < 10 * s:
            out[letter] = 0.0
            continue
        above = [-int(d * s) for d in range(-8, 40, 3)]
        below = [int(d * s) for d in range(-8, 40, 3)]
        top = _slanted_edge(pen, x0 - 4 * s, x1 + 4 * s, y0, above)
        bottom = _slanted_edge(pen, x0 - 4 * s, x1 + 4 * s, y1, below)
        left = _vertical_edge(pen, y0 - 8 * s, y1 + 8 * s, [x0 - d * s for d in range(-12, 44, 3)], [int(v * s) for v in (-8, 0, 8)])
        right = _vertical_edge(pen, y0 - 8 * s, y1 + 8 * s, list(np.arange(x1 + 2 * s, max(col_right + 30 * s, x1 + 60 * s), 4 * s)), [int(v * s) for v in (-8, 0, 8)])
        out[letter] = round(min(top, bottom, left, right), 3)
    return out


def boxed_letters(scores: dict[str, float]) -> list[str]:
    """Letters judged boxed: none, one, or several when no option stands clear of the next."""
    ranked = sorted(scores.items(), key=lambda kv: -kv[1])
    if not ranked or ranked[0][1] < BOX_MIN:
        return []
    top = ranked[0]
    return sorted(l for l, v in ranked if v >= BOX_MIN and top[1] - v < BOX_MARGIN)


# ----------------------------------------------------------------------------------------- page / document


@dataclass
class PageRead:
    page: int
    questions: list[dict]  # {"read": int|None, "english": [letters], "hindi": [letters]|None, "stem": str, "options": {}, "scores": {...}}
    notes: list[str] = field(default_factory=list)
    english_side: str = ""


@dataclass
class PageRaw:
    """Everything read from one page image: the level page and the words of each column."""

    page: int
    dpi: int
    size: tuple[int, int]
    divider: int
    side: str  # English column: left | right
    words: dict[str, list[Word]]  # "left" / "right"
    gray: object = None  # PIL image, not pickled
    hindi_latin: list[Word] = field(default_factory=list)  # Hindi column read with `eng` alone and by marker strips: Latin option letters only
    english_extra: list[Word] = field(default_factory=list)  # option letters found by the marker-strip pass in the English column


def _detect_english_side(gray, divider: int) -> str:
    """'left' or 'right': the column whose OCR (eng) yields more real words."""
    w = gray.width
    scores = {}
    for side, box in (("left", (0, int(gray.height * 0.12), divider - 4, int(gray.height * 0.9))), ("right", (divider + 4, int(gray.height * 0.12), w, int(gray.height * 0.9)))):
        words = _tsv_words(gray.crop(box))
        scores[side] = sum(1 for x in words if re.fullmatch(r"[A-Za-z]{3,}", x.text) and x.conf > 50)
    return "left" if scores["left"] >= scores["right"] else "right"


def _strip_markers(clean, words: list[Word], x_lo: int, x_hi: int, top: int, bottom: int, s: float) -> list[Word]:
    """Option letters of the Hindi column read from narrow vertical strips at the marker columns.

    Whole-column OCR of the Hindi column misreads many Latin '(a)' markers next to Devanagari words. A strip
    only as wide as the marker holds no Hindi text, so a Latin-only pass reads it reliably. The marker columns
    are taken from the markers the two whole-column passes did find (the left margin, and the middle of the
    column when options are laid two to a row).
    """
    import pytesseract

    xs = sorted(w.x0 for _, w in _option_markers(words))
    if not xs:
        return []
    clusters: list[list[int]] = [[xs[0]]]
    for x in xs[1:]:
        if x - clusters[-1][-1] > 60 * s:
            clusters.append([x])
        else:
            clusters[-1].append(x)
    found: list[Word] = []
    for cl in clusters[:2]:
        if len(cl) < 2 and cl is not clusters[0]:
            continue
        mx = sorted(cl)[len(cl) // 2]
        x0, x1 = int(max(mx - 30 * s, x_lo)), int(min(mx + 55 * s, x_hi))
        strip = clean.crop((x0, top, x1, bottom))
        data = pytesseract.image_to_data(strip, lang="eng", config="--psm 11 -c tessedit_char_whitelist=()abcdABCD", output_type=pytesseract.Output.DICT)
        for i, text in enumerate(data["text"]):
            text = text.strip()
            if re.fullmatch(r"\([a-dA-D]\)", text):
                found.append(Word(text, x0 + data["left"][i], top + data["top"][i], x0 + data["left"][i] + data["width"][i], top + data["top"][i] + data["height"][i], float(data["conf"][i])))
    return found


def acquire_page(pdf: Path, number: int, dpi: int = _REF_DPI, english_column: str = "auto", cache_dir: Path | None = None) -> PageRaw:
    """Render, level and OCR (both columns) one page; cached under cache_dir when given (scratch use only)."""
    import pickle

    from PIL import Image

    from ..pdf.ocr import deskew, remove_rules, render_gray

    if cache_dir:
        cache_dir = Path(cache_dir)
        pkl, png = cache_dir / f"p{number}.pkl", cache_dir / f"p{number}.png"
        if pkl.exists() and png.exists():
            raw = pickle.loads(pkl.read_bytes())
            raw.gray = Image.open(png).convert("L")
            return raw
    gray = deskew(render_gray(pdf, number, dpi))
    s = dpi / _REF_DPI
    divider = find_divider(gray, dpi)
    side = english_column if english_column in ("left", "right") else _detect_english_side(gray, divider)
    clean = remove_rules(gray, min_length=max(int(60 * s), 15))
    cols = {"left": (0, divider - 3), "right": (divider + 3, gray.width)}
    words: dict[str, list[Word]] = {}
    for name, (x0, x1) in cols.items():
        top, bottom = int(gray.height * 0.045), int(gray.height * 0.97)
        lang = "eng" if name == side else "hin+eng"  # Hindi digits and Latin letters; the Hindi words themselves are not used
        words[name] = [Word(w.text, w.x0 + x0, w.y0 + top, w.x1 + x0, w.y1 + top, w.conf) for w in _tsv_words(clean.crop((x0, top, x1, bottom)), lang)]
    hx0, hx1 = cols["right" if side == "left" else "left"]
    top, bottom = int(gray.height * 0.045), int(gray.height * 0.97)
    latin = [Word(w.text, w.x0 + hx0, w.y0 + top, w.x1 + hx0, w.y1 + top, w.conf) for w in _tsv_words(clean.crop((hx0, top, hx1, bottom)), "eng")]
    latin += _strip_markers(clean, words["right" if side == "left" else "left"] + latin, hx0, hx1, top, bottom, s)
    ex0, ex1 = cols[side]
    english_extra = _strip_markers(clean, words[side], ex0, ex1, top, bottom, s)
    raw = PageRaw(number, dpi, gray.size, divider, side, words, gray, latin, english_extra)
    if cache_dir:
        cache_dir.mkdir(parents=True, exist_ok=True)
        gray.save(png)
        raw.gray = None
        pkl.write_bytes(pickle.dumps(raw))
        raw.gray = gray
    return raw


def interpret_page(raw: PageRaw) -> PageRead:
    """Questions of one page: number read, English text, and the boxed option(s) in each column."""
    number, dpi, side = raw.page, raw.dpi, raw.side
    divider = raw.divider
    cols = {"left": (0, divider - 3), "right": (divider + 3, raw.size[0])}
    hindi_side = "right" if side == "left" else "left"
    page = PageRead(page=number, questions=[], english_side=side)
    ew, hw = raw.words[side], raw.words[hindi_side]
    emarks = _question_markers(ew, cols[side][0], cols[side][1] - cols[side][0], raw.size[1])
    pen = pen_mask(raw.gray, raw.words["left"] + raw.words["right"], dpi, raw.divider)
    e_blocks, h_blocks = find_blocks(ew, getattr(raw, "english_extra", None)), find_blocks(hw, getattr(raw, "hindi_latin", None))
    paired = len(e_blocks) == len(h_blocks)
    if not paired:
        page.notes.append(f"page {number}: {len(e_blocks)} English and {len(h_blocks)} Hindi option groups; Hindi column not matched on this page")
    h_for = {id(b): h_blocks[i] for i, b in enumerate(e_blocks)} if paired else {}
    prev_end = 0.0
    for block in e_blocks:
        a = block.markers["A"]
        above = [(m, n) for m, n in emarks if m.y0 < a.y0 and m.y0 >= prev_end]
        marker, read = above[-1] if above else (None, None)
        marker_ids = {id(w) for w in block.markers.values()}
        t = marker.y0 - 0.5 * marker.h if marker is not None else a.y0
        stem = [w for w in ew if t <= w.cy < a.y0 - 0.3 * a.h and w is not marker and id(w) not in marker_ids and not (marker is not None and w.x1 <= marker.x1 + 2 and abs(w.cy - marker.cy) < marker.h)] if marker is not None else []
        entry = {"read": read, "english": [], "hindi": None, "stem": _join(stem), "options": block.text(), "scores": {}}
        escores = ring_scores(pen, block, cols[side][1], dpi)
        entry["english"], entry["scores"]["english"] = boxed_letters(escores), escores
        hb = h_for.get(id(block))
        if hb is not None:
            hscores = ring_scores(pen, hb, cols[hindi_side][1], dpi)
            entry["hindi"], entry["scores"]["hindi"] = boxed_letters(hscores), hscores
        page.questions.append(entry)
        prev_end = max(w.y1 for ws in block.words.values() for w in ws) if any(block.words.values()) else a.y1
    return page


def read_page(pdf: Path, number: int, dpi: int = _REF_DPI, english_column: str = "auto", cache_dir: Path | None = None) -> PageRead:
    return interpret_page(acquire_page(pdf, number, dpi, english_column, cache_dir))


def decide(english: list[str], hindi: list[str] | None) -> tuple[str, str, str]:
    """(answer, status, note) from the letters found in the English and Hindi columns."""
    def single(v):
        return len(v) == 1 and v[0] in LETTERS

    if hindi is None:
        hindi_state = "unmatched"
    else:
        hindi_state = "none" if not hindi else ("one" if single(hindi) else "bad")
    eng_state = "none" if not english else ("one" if single(english) else "bad")
    if eng_state == "bad" or hindi_state == "bad":
        shown = f"English {english or '-'} / Hindi {hindi if hindi is not None else 'not matched'}"
        return "", "blank", f"several boxed options ({shown}); answer left empty"
    if eng_state == "one" and hindi_state == "one":
        if english[0] == hindi[0]:
            return english[0], "confident", ""
        return "", "blank", f"columns disagree: English box {english[0]}, Hindi box {hindi[0]}; answer left empty"
    if eng_state == "one":
        why = "no Hindi box found" if hindi_state == "none" else "Hindi column not matched to this question"
        return english[0], "one-column", f"English column only ({why})"
    if hindi_state == "one":
        return hindi[0], "one-column", "Hindi column only (no English box found)"
    return "", "blank", "no box found in either column; answer left empty"


def assign_numbers(pages: list[PageRead], total: int = EXPECTED_QUESTIONS) -> list[KeyRow]:
    """Number the questions in reading order from the OCR'd markers.

    A number read is kept when it continues the sequence (1-3 above the previous number) or the next question's
    read continues from it; an isolated misread is replaced by previous+1 with a note. Numbers above `total`
    are dropped as noise (instruction pages).
    """
    flat = [(page, q) for page in pages for q in page.questions]
    rows: list[KeyRow] = []
    prev = 0
    for i, (page, q) in enumerate(flat):
        read = q["read"]
        nxt = flat[i + 1][1]["read"] if i + 1 < len(flat) else None
        valid = read is not None and 1 <= read <= total
        ok_prev = valid and 0 < read - prev <= 3
        ok_next = valid and nxt is not None and 0 < nxt - read <= 3 and read > prev
        note = ""
        if valid and (ok_prev or ok_next or (i == 0 and read <= 3)):
            number = read
            if read - prev > 1 and prev:
                note = f"question number gap before {read}"
        else:
            number = prev + 1
            note = f"number read as {read}, sequence says {number}"
        if number > total:
            continue  # beyond the paper: not a question
        ans, status, dec = decide(q["english"], q["hindi"])
        rows.append(KeyRow(number=number, answer=ans, status=status, note="; ".join(x for x in (note, dec) if x), english_letters=q["english"], hindi_letters=q["hindi"] or [], page=page.page, stem=q["stem"], options=q["options"]))
        prev = number
    return rows


def read_key_boxes(pdf: Path, dpi: int | None = None, english_column: str = "auto", workers: int = 3, progress=None, cache_dir: Path | None = None) -> tuple[list[KeyRow], list[str]]:
    """Run the whole pipeline over every page of a key-booklet scan: rows plus general notes."""
    from ..pdf.ocr import page_count, require_tesseract

    require_tesseract()
    n = page_count(pdf)
    dpi = dpi or _REF_DPI

    def job(p):
        page = read_page(pdf, p, dpi, english_column, cache_dir)
        if progress:
            progress(p, n)
        return page

    with ThreadPoolExecutor(max_workers=max(workers, 1)) as pool:
        pages = list(pool.map(job, range(1, n + 1)))
    rows = assign_numbers(pages)
    general = [note for page in pages for note in page.notes]
    seen = [r.number for r in rows]
    dup = sorted({x for x in seen if seen.count(x) > 1})
    if dup:
        general.append(f"duplicate question numbers: {dup}")
    gaps = [x for x in range(1, EXPECTED_QUESTIONS + 1) if x not in set(seen)]
    if gaps:
        general.append(f"question numbers not found: {gaps}")
    return rows, general


def write_outputs(rows: list[KeyRow], out: Path, meta: dict) -> tuple[Path, Path]:
    """Write the review CSV (question_number,answer,note) and the sidecar <out>.questions.json."""
    import csv
    import json

    out = Path(out)
    by_number: dict[int, KeyRow] = {}
    for row in sorted(rows, key=lambda r: (r.number, r.page)):
        by_number.setdefault(row.number, row)  # a duplicate number keeps its first row; the duplicate is reported in the notes
    with out.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(("question_number", "answer", "note"))
        for number in sorted(by_number):
            r = by_number[number]
            writer.writerow((number, r.answer, r.note))
    sidecar = out.with_name(out.name + ".questions.json")
    questions = {str(n): {"stem": r.stem, "options": r.options, "page": r.page, "status": r.status} for n, r in sorted(by_number.items())}
    sidecar.write_text(json.dumps({"meta": meta, "questions": questions}, ensure_ascii=False, indent=1), encoding="utf-8")
    return out, sidecar
