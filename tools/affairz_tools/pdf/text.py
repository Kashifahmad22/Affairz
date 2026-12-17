import os
import re
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from pypdf import PdfReader

from . import columns as cols
from .ocr import OcrUnavailable, image_backed_pages, ocr_page, require_tesseract


@dataclass(frozen=True)
class PageText:
    number: int  # 1-based
    text: str  # the English column on two-column pages
    method: Literal["PDF_TEXT", "OCR"]
    hindi_text: str | None = None  # the Unicode Devanagari column, when the page has one
    ocr_confidence: float | None = None  # mean word confidence of the OCR, 0-1


def page_texts(pdf: Path, ocr: bool = True, min_chars: int = 40, lang: str = "hin+eng") -> list[PageText]:
    """Read each page's text layer; pages with fewer than min_chars characters fall back to OCR.

    Raises OcrUnavailable when a page needs OCR and Tesseract/Poppler are missing.
    """
    reader = PdfReader(str(pdf))
    pages: list[PageText] = []
    for index, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        if ocr and len(text.strip()) < min_chars:
            pages.append(PageText(index, ocr_page(pdf, index, lang=lang), "OCR"))
        else:
            pages.append(PageText(index, text, "PDF_TEXT"))
    return pages


_LONE_NUMBER = re.compile(r"^\W*\d{1,3}\W*$")
HINDI_NOT_EXTRACTED = "English only"
LEGACY_HINDI_WARNING = "Hindi column not extracted (legacy font); English only"
SCANNED_HINDI_WARNING = "Hindi column not extracted (scanned page); English only"
BOTH_ENGLISH_SHARE = 0.15  # both columns look English: a two-column English paper, read left then right
UNSURE_SHARE = 0.08
COVER_SHARE = 0.15  # an OCR'd English crop with fewer English function words than this is not question text


def _decide_side(left: str, right: str, mode: str) -> tuple[str, str | None]:
    """Which column is English: 'left', 'right' or 'both', and a warning when the call was not clear."""
    if mode in ("left", "right"):
        return mode, None
    a, b = cols.english_share(left), cols.english_share(right)
    if min(a, b) >= BOTH_ENGLISH_SHARE and min(a, b) >= 0.6 * max(a, b):  # OCR noise from Devanagari still scores ~0.2
        return "both", None
    winner = "left" if a >= b else "right"
    if max(a, b) < UNSURE_SHARE:
        return "left", "could not tell which column is English; used the left column (pass --english-column left|right)"
    return winner, None


def _text_split(pdf: Path, number: int, page: "cols.PageWords", doc_gutter: float | None):
    """(left, right) layout text of a text-layer page with two columns, or None."""
    cut = cols.footer_cut(page.words, page.height)
    body = [w for w in page.words if cut is None or w.y0 < cut]  # a centred page number would fill the gutter
    gutter = cols.find_gutter(body, page.width)
    middle = (gutter[0] + gutter[1]) / 2 if gutter else None
    if middle is None and doc_gutter is not None and len(page.words) >= 8:
        crossing = sum(1 for w in body if w.x0 < doc_gutter < w.x1)
        left_words = sum(1 for w in body if (w.x0 + w.x1) / 2 < doc_gutter)
        if crossing <= cols.MAX_CROSSING_SHARE * len(body) and 0 < left_words < len(body):
            middle = doc_gutter
    if middle is None:
        return None
    left = cols.crop_text(pdf, number, 0, middle, cut, page.height)
    right = cols.crop_text(pdf, number, middle, page.width, cut, page.height)
    return left.replace("\f", ""), right.replace("\f", "")


def read_pages(pdf: Path, ocr: bool = True, min_chars: int = 40, lang: str = "hin+eng", keep_text: Callable[[str], bool] | None = None, english_column: str = "auto") -> tuple[list[PageText], list[str]]:
    """Like page_texts, but column-aware, and a sparse page that cannot be read is skipped and named in a warning.

    Two-column bilingual pages are split at the gutter and only the English column becomes the page text
    (`english_column` is left, right or auto = judged from the words). A Hindi column in real Unicode is kept as
    `hindi_text`; Hindi in a legacy font (it extracts as Latin-looking garbage) is never imported.
    A sparse page is skipped when OCR is disabled and it has no text, or when OCR is unavailable.
    keep_text(text) -> True keeps a short page as its text layer (e.g. an answer-key page that holds entries).
    Returns (readable pages, warnings); the caller decides what to do when no page is readable.
    """
    if english_column not in cols.COLUMN_MODES:
        raise ValueError(f"english_column must be one of {', '.join(cols.COLUMN_MODES)}")
    reader = PdfReader(str(pdf))
    boxes: list[cols.PageWords] = []
    try:
        boxes = cols.read_page_words(pdf)  # needs poppler's pdftotext; without it pages are read as one column
    except (RuntimeError, OSError):
        boxes = []
    if boxes and len(boxes) != len(reader.pages):
        boxes = []
    gutters = [g for p in boxes if p.words and (g := cols.find_gutter(p.words, p.width))]
    doc_gutter = sorted((a + b) / 2 for a, b in gutters)[len(gutters) // 2] if len(gutters) >= 2 else None

    entries: list[dict] = []
    warnings: list[str] = []
    scan = _ScanState(english_column)
    scans = image_backed_pages(pdf) if ocr else set()
    scan_numbers: list[int] = []
    for index, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        if index in scans and not (keep_text is not None and keep_text(text)):
            scan_numbers.append(index)
            entries.append({"number": index, "method": "OCR"})
        elif len(text.strip()) >= min_chars or (keep_text is not None and keep_text(text)) or _LONE_NUMBER.match(text.strip()):
            # (a page holding only its page number is a blank page, not a scan to OCR)
            split = _text_split(pdf, index, boxes[index - 1], doc_gutter) if boxes and boxes[index - 1].words else None
            entries.append({"number": index, "text": text, "split": split, "method": "PDF_TEXT"})
        elif not ocr:
            if text.strip():
                entries.append({"number": index, "text": text, "split": None, "method": "PDF_TEXT"})
            else:
                warnings.append(f"page {index}: no text layer and OCR is disabled; page skipped")
        else:
            scan_numbers.append(index)
            entries.append({"number": index, "method": "OCR", "sparse": True})

    scan.run_checked(pdf, scan_numbers, lang, entries, warnings)
    side, note = "left", None
    split_pages = [e for e in entries if e["split"]]
    if split_pages:
        side, note = _decide_side("\n".join(e["split"][0] for e in split_pages), "\n".join(e["split"][1] for e in split_pages), english_column)
        if note:
            warnings.append(note)
    legacy_seen = False
    pages: list[PageText] = []
    for e in entries:
        if e["method"] == "OCR":
            pages.append(PageText(e["number"], e["text"], "OCR", None, e.get("confidence")))
            continue
        if not e["split"]:
            pages.append(PageText(e["number"], e["text"], "PDF_TEXT"))
            continue
        left, right = e["split"]
        if side == "both":
            pages.append(PageText(e["number"], cols.despace(left + "\n" + right), "PDF_TEXT"))
            continue
        english, other = (left, right) if side == "left" else (right, left)
        hindi = other if cols.is_unicode_hindi(other) else None
        legacy_seen = legacy_seen or (hindi is None and cols.looks_legacy_hindi(other))
        pages.append(PageText(e["number"], cols.despace(english), "PDF_TEXT", hindi))
    if legacy_seen:
        warnings.append(LEGACY_HINDI_WARNING)
    warnings.extend(scan.warnings)
    return pages, warnings


class _ScanState:
    """OCR of scanned pages: the English column is cropped out of the rendered page before OCR.

    Pages are rendered and their gutter found first (cheap); the English side is judged once from a sample
    page; then the column crops are OCRed in parallel (one Tesseract thread per process, which is faster than
    letting every Tesseract spread over all cores).
    """

    def __init__(self, mode: str):
        self.mode = mode
        self.side: str | None = mode if mode in ("left", "right") else None
        self.warnings: list[str] = []
        self.entries: dict[int, dict] = {}
        self.failures: dict[int, OcrUnavailable] = {}
        self.skipped: dict[int, str] = {}

    def run_checked(self, pdf: Path, numbers: list[int], lang: str, entries: list[dict], warnings: list[str]) -> None:
        """OCR the scan pages named by `numbers` and fill in their placeholder entries; unreadable pages are dropped with a warning."""
        if not numbers:
            return
        try:
            require_tesseract()
            self.run(pdf, numbers, lang)
        except OcrUnavailable as error:
            self.failures.update({n: error for n in numbers if n not in self.entries})
        kept: list[dict] = []
        for entry in entries:
            if entry["method"] != "OCR" or "text" in entry:
                kept.append(entry)
            elif entry["number"] in self.entries:
                kept.append(self.entries[entry["number"]])
            elif entry["number"] in self.skipped:
                warnings.append(f"page {entry['number']}: {self.skipped[entry['number']]}; page skipped")
            else:
                kind = "sparse text" if entry.get("sparse") else "scanned page"
                warnings.append(f"page {entry['number']}: {kind} and OCR unavailable; page skipped ({self.failures.get(entry['number'], 'not read')})")
        entries[:] = kept

    def run(self, pdf: Path, numbers: list[int], lang: str) -> None:
        from concurrent.futures import ThreadPoolExecutor

        from .ocr import binarize, deskew, ocr_crop, remove_rules, render_gray

        os.environ.setdefault("OMP_THREAD_LIMIT", "1")
        images: dict[int, object] = {}
        middles: dict[int, tuple[float, float] | None] = {}
        for number in numbers:
            try:
                image = render_gray(pdf, number)
                if image is None:
                    raise OcrUnavailable("page could not be rendered")
            except OcrUnavailable as error:
                self.failures[number] = error
                continue
            image = binarize(remove_rules(deskew(image)))
            images[number] = image
            middles[number] = _ink_gap(image)
        found = sorted((m for m in middles.values() if m is not None), key=lambda g: g[0] + g[1])
        typical = found[len(found) // 2] if len(found) >= 2 else None
        for number, middle in middles.items():
            middles[number] = middle if middle is not None else typical

        def boxes(number: int, side: str | None = None):
            """Crop boxes. The scan is tilted and the text ragged, so a cut errs towards the English column:
            two thirds across the gap when English is on the left, one third when it is on the right."""
            image = images[number]
            start, end = middles[number]
            share = {"left": 0.65, "right": 0.35}.get(side, 0.5)
            cut = int((start + (end - start) * share) * image.width)
            return {"left": (0, 0, cut, image.height), "right": (cut, 0, image.width, image.height)}

        columned = [n for n in images if middles[n] is not None]
        sampled: dict[tuple[int, str], object] = {}
        if self.side is None and columned:
            # Judge the English side from a few pages in the body of the paper (a cover page is mostly
            # instructions in both languages), pooling their text.
            start = len(columned) // 4
            pooled = {"left": [], "right": []}
            for number in columned[start : start + 3]:
                for name, box in boxes(number).items():
                    sampled[(number, name)] = ocr_crop(images[number], box)
                    pooled[name].append(sampled[(number, name)].text)
            left, right = "\n".join(pooled["left"]), "\n".join(pooled["right"])
            if len(left.split()) + len(right.split()) >= 40:
                self.side, note = _decide_side(left, right, self.mode)
                if note:
                    self.warnings.append(note)
        side = self.side or "left"
        wanted = ("left", "right") if side == "both" else (side,)
        jobs = [(n, name) for n in columned for name in wanted if (n, name) not in sampled]

        def work(job):
            number, name = job
            return job, ocr_crop(images[number], boxes(number, None if side == "both" else side)[name])

        with ThreadPoolExecutor(max_workers=max(1, min(4, os.cpu_count() or 1))) as pool:
            for job, crop in pool.map(work, jobs):
                sampled[job] = crop
        for number in images:
            if number not in columned:  # no gutter anywhere to borrow: a cover page or a single-column scan
                self.entries[number] = {"number": number, "text": ocr_page(pdf, number, lang=lang), "method": "OCR", "split": None}
                continue
            parts = [sampled[(number, name)] for name in wanted]
            text = "\n".join(c.text for c in parts)
            if len(text.split()) >= 20 and cols.english_share(text) < COVER_SHARE:
                # A cover page with only Hindi instructions, say: the English crop is noise, not question text.
                self.skipped[number] = "no English text recognised in the English column (cover or Hindi-only page)"
                continue
            confidences = [c.confidence for c in parts if c.confidence is not None]
            self.entries[number] = {
                "number": number,
                "text": "\n".join(c.text for c in parts),
                "method": "OCR",
                "split": None,
                "confidence": round(sum(confidences) / len(confidences), 3) if confidences else None,
            }
        if columned and side != "both":
            self.warnings.append(SCANNED_HINDI_WARNING)


def _ink_gap(image) -> tuple[float, float] | None:
    """The empty strip between the columns of a scanned page, as shares of its width, or None without one."""
    from .ocr import find_ink_gutter

    return find_ink_gutter(image)
