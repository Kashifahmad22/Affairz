import re
import shutil
from dataclasses import dataclass
from pathlib import Path


class OcrUnavailable(RuntimeError):
    """Tesseract or Poppler is not installed, so scanned pages cannot be read."""


INSTALL_HINT = (
    "OCR needs the system packages tesseract (with Hindi data) and poppler. "
    "Debian/Ubuntu: apt-get install tesseract-ocr tesseract-ocr-hin tesseract-ocr-eng poppler-utils. "
    "macOS: brew install tesseract tesseract-lang poppler."
)


def require_tesseract() -> None:
    if shutil.which("tesseract") is None:
        raise OcrUnavailable(f"tesseract not found on PATH. {INSTALL_HINT}")


def ocr_page(pdf: Path, number: int, lang: str = "hin+eng") -> str:
    """OCR one 1-based page of a PDF."""
    require_tesseract()
    import pytesseract
    from pdf2image import convert_from_path
    from pdf2image.exceptions import PDFInfoNotInstalledError

    try:
        images = convert_from_path(str(pdf), dpi=300, first_page=number, last_page=number)
    except PDFInfoNotInstalledError as error:
        raise OcrUnavailable(f"poppler not found on PATH. {INSTALL_HINT}") from error
    if not images:
        return ""
    try:
        return pytesseract.image_to_string(images[0], lang=lang)
    except pytesseract.TesseractError as error:
        raise OcrUnavailable(f"tesseract failed for language {lang!r} ({error}). {INSTALL_HINT}") from error


class PdfUnreadable(RuntimeError):
    """The PDF could not be opened or rendered."""


def page_count(pdf: Path) -> int:
    from pdf2image import pdfinfo_from_path
    from pdf2image.exceptions import PDFInfoNotInstalledError, PDFPageCountError, PDFSyntaxError

    try:
        return int(pdfinfo_from_path(str(pdf))["Pages"])
    except PDFInfoNotInstalledError as error:
        raise OcrUnavailable(f"poppler not found on PATH. {INSTALL_HINT}") from error
    except (PDFPageCountError, PDFSyntaxError, KeyError, ValueError) as error:
        raise PdfUnreadable(f"Cannot read PDF {Path(pdf).name}: {type(error).__name__}") from None


def render_pages_png(pdf: Path, dpi: int = 200):
    """Yield (1-based page number, PNG bytes) for every page. Needs poppler."""
    import io

    from pdf2image import convert_from_path
    from pdf2image.exceptions import PDFInfoNotInstalledError, PDFPageCountError, PDFSyntaxError

    try:
        for number in range(1, page_count(pdf) + 1):
            images = convert_from_path(str(pdf), dpi=dpi, first_page=number, last_page=number)
            if images:
                buffer = io.BytesIO()
                images[0].save(buffer, format="PNG")
                yield number, buffer.getvalue()
    except PDFInfoNotInstalledError as error:
        raise OcrUnavailable(f"poppler not found on PATH. {INSTALL_HINT}") from error
    except (PDFPageCountError, PDFSyntaxError) as error:
        raise PdfUnreadable(f"Cannot read PDF {Path(pdf).name}: {type(error).__name__}") from None


# --- scanned two-column pages -------------------------------------------------------------------------------

_BAND = (0.38, 0.66)  # where the gutter may lie, as a share of the page width
_SPIKE = 0.012  # ink spikes narrower than this share of the width (the printed divider rule) do not block the gutter
_BOOKLET_CODE = re.compile(r"^\W*[A-Z]{2,6}\s*[-–—]\s*\d{1,2}\s*[-–—]\s*\d{1,3}\W*$")
_PAGE_FOOTER = re.compile(r"^[\W_]*\d{1,3}[\W_]*$")
_OPTION_OR_NUMBER = re.compile(r"^\s*(?:[(\[{]\s*[a-eA-E]\s*[)\]}]|\d{1,3}\s*[.)])")
_JUNK_PREFIX = re.compile(r"^[^\s\d()]{1,6}\s+(?=\d{1,3}\.\s+[A-Z])")
_COMMA_NUMBER = re.compile(r"^(\d{1,3}),\s+(?=[A-Z])")
_BOX_NOISE = re.compile(r"^[\s|\[\]{}_~‘’']+|[\s|\[\]{}_~‘’']+$")


@dataclass(frozen=True)
class OcrColumn:
    text: str
    confidence: float | None  # mean word confidence, 0-1; None when nothing was read


def render_gray(pdf: Path, number: int, dpi: int = 300):
    """Render one 1-based page as a grayscale PIL image (needs poppler)."""
    from pdf2image import convert_from_path
    from pdf2image.exceptions import PDFInfoNotInstalledError

    try:
        images = convert_from_path(str(pdf), dpi=dpi, first_page=number, last_page=number)
    except PDFInfoNotInstalledError as error:
        raise OcrUnavailable(f"poppler not found on PATH. {INSTALL_HINT}") from error
    return images[0].convert("L") if images else None


def _runs(mask) -> list[tuple[int, int]]:
    out, start = [], None
    for i, value in enumerate(mask):
        if value and start is None:
            start = i
        elif not value and start is not None:
            out.append((start, i))
            start = None
    if start is not None:
        out.append((start, len(mask)))
    return out


def find_ink_gutter(image) -> tuple[float, float] | None:
    """(start, end) of the gutter as shares of the page width, from the ink profile of the rendered page.

    Dark pixels are counted per column over the body of the page; a thin vertical rule or QR code edge does
    not block the strip (the profile is eroded first). None when the page has no empty strip in the central
    band (a cover page or a single-column page).
    """
    import numpy as np

    small = image.resize((max(image.width // 2, 1), max(image.height // 2, 1)))
    a = np.asarray(small, dtype=float)
    h, w = a.shape
    dark = a < (a.mean() - 40)
    body = dark[int(h * 0.1) : int(h * 0.9)]
    profile = body.mean(axis=0)
    reach = max(2, int(w * _SPIKE))
    padded = np.pad(profile, reach, mode="edge")
    eroded = np.min([padded[i : i + w] for i in range(2 * reach + 1)], axis=0)
    median = float(np.median(profile[int(w * 0.1) : int(w * 0.9)]))
    if median <= 0:
        return None
    # A real two-column page has text lines on both sides over much of its height; a single line of words
    # (or a sparse page) has empty strips between words that are not gutters.
    rows = body.shape[0]
    middle_x = int(w * (_BAND[0] + _BAND[1]) / 2)
    if min((body[:, :middle_x].any(axis=1).sum() / rows), (body[:, middle_x:].any(axis=1).sum() / rows)) < 0.25:
        return None
    for level in (0.12, 0.25, 0.5):
        # Erosion widened every empty strip by `reach` on each side; take that back to get the true gap, then
        # clip it to the central band.
        runs = [(max(s + reach, w * _BAND[0]), min(e - reach, w * _BAND[1])) for s, e in _runs(eroded < level * median) if e - s > 2 * reach]
        runs = [(s, e) for s, e in runs if e > s]
        if runs:
            start, end = max(runs, key=lambda r: r[1] - r[0])
            if (end - start) >= w * 0.008:
                return start / w, end / w
    return None


def ocr_crop(image, box: tuple[int, int, int, int], lang: str = "eng", psm: int = 4) -> OcrColumn:
    """OCR one rectangular crop (left, top, right, bottom in pixels) with per-line cleaning.

    Header lines (booklet codes), page footers, digit-only watermark lines and low-confidence QR-code
    noise are dropped; hand-drawn answer boxes only add stray bar glyphs, which are trimmed.
    """
    import pytesseract

    crop = image.crop(box)
    try:
        data = pytesseract.image_to_data(crop, lang=lang, config=f"--psm {psm}", output_type=pytesseract.Output.DICT)
    except pytesseract.TesseractError as error:
        raise OcrUnavailable(f"tesseract failed for language {lang!r} ({error}). {INSTALL_HINT}") from error
    height = crop.height
    lines: dict[tuple[int, int, int], list[int]] = {}
    for i, word in enumerate(data["text"]):
        if word.strip() and float(data["conf"][i]) >= 0:
            lines.setdefault((data["block_num"][i], data["par_num"][i], data["line_num"][i]), []).append(i)
    records: list[dict] = []
    for indices in lines.values():
        words = [data["text"][i].strip() for i in indices]
        records.append(
            {
                "words": words,
                "indices": indices,
                "top": min(data["top"][i] for i in indices),
                "bottom": max(data["top"][i] + data["height"][i] for i in indices),
                "left": min(data["left"][i] for i in indices),
                "text": " ".join(words),
            }
        )
    records = _attach_lone_numbers(records)
    kept: list[tuple[int, str]] = []
    confs: list[float] = []
    for record in sorted(records, key=lambda r: r["top"]):
        words, indices = record["words"], record["indices"]
        line = _BOX_NOISE.sub("", record["text"])
        line = _JUNK_PREFIX.sub("", line)  # QR-code noise to the left of an item number
        line = _COMMA_NUMBER.sub(r"\1. ", line)
        if not line:
            continue
        mean = sum(float(data["conf"][i]) for i in indices) / len(indices)
        top = record["top"]
        marker = bool(_OPTION_OR_NUMBER.match(line))
        if _BOOKLET_CODE.match(line) or (_PAGE_FOOTER.match(line) and top > height * 0.8):
            continue
        if top < height * 0.085 and len(words) <= 4 and not marker:
            continue
        if re.fullmatch(r"[\d\s.:/\\-]{4,}", line) and not marker:
            continue  # a watermark number
        if mean < 30 and not marker:
            continue  # QR code / watermark noise
        kept.append((top, line))
        confs.extend(float(data["conf"][i]) for i in indices)
    return OcrColumn("\n".join(line for _, line in sorted(kept, key=lambda k: k[0])), round(sum(confs) / len(confs) / 100, 3) if confs else None)


_LONE_NUMBER = re.compile(r"^\d{1,3}\s*[.,]$")


def _attach_lone_numbers(records: list[dict]) -> list[dict]:
    """Put a question number that Tesseract read as a line of its own back in front of its line.

    The number hangs to the left of the first line of the question and sits a few pixels lower or higher, so
    sorting by line top can put it after the line (`With reference to ...` then `141.`). A lone number is
    joined to the nearest line to its right whose vertical span covers the number's middle.
    """
    out = list(records)
    for number in [r for r in records if _LONE_NUMBER.match(r["text"].strip())]:
        middle = (number["top"] + number["bottom"]) / 2
        mates = [r for r in out if r is not number and r["left"] > number["left"] and r["top"] <= middle <= r["bottom"]]
        if not mates:
            continue
        mate = min(mates, key=lambda r: r["left"])
        mate["text"] = f"{number['text'].strip()} {mate['text']}"
        mate["words"] = [number["text"].strip(), *mate["words"]]
        mate["left"] = number["left"]
        out.remove(number)
    return out


def image_backed_pages(pdf: Path) -> set[int]:
    """1-based pages that are one big picture (a scan), whatever text layer sits on top.

    Scanners and some OCR tools add an invisible text layer to such pages; it is unreliable (Hindi comes out
    as noise and columns interleave), so the pages are re-read with the toolkit's own column-cropped OCR.
    Empty when poppler's pdfimages is missing.
    """
    import subprocess

    from pypdf import PdfReader

    try:
        listing = subprocess.run(["pdfimages", "-list", str(pdf)], capture_output=True, check=True, timeout=120).stdout.decode("utf-8", errors="replace")
        sizes = [(float(p.mediabox.width), float(p.mediabox.height)) for p in PdfReader(str(pdf)).pages]
    except (OSError, subprocess.SubprocessError, ValueError):
        return set()
    covered: dict[int, float] = {}
    for line in listing.splitlines()[2:]:
        fields = line.split()
        try:
            page, width, height, xppi, yppi = int(fields[0]), float(fields[3]), float(fields[4]), float(fields[12]), float(fields[13])
        except (IndexError, ValueError):
            continue
        if 1 <= page <= len(sizes) and xppi > 0 and yppi > 0:
            area = (width / xppi * 72) * (height / yppi * 72)
            covered[page] = max(covered.get(page, 0.0), area / (sizes[page - 1][0] * sizes[page - 1][1]))
    return {page for page, share in covered.items() if share >= 0.85}


_SKEW_LIMIT = 8.0  # degrees searched either way
_SKEW_MIN = 0.15  # tilts smaller than this are left alone


def estimate_skew(image) -> float:
    """Tilt of the text lines in degrees (PIL convention: positive means the page must be turned counter-clockwise).

    Projection-profile search on a quarter-size ink map: the rotation that makes the row sums of the ink
    most uneven (text lines separated by white gaps) is the one that makes the lines level. Returns 0.0 for
    a page without enough ink to judge.
    """
    import numpy as np
    from PIL import Image

    small = image.resize((max(image.width // 4, 1), max(image.height // 4, 1)))
    a = np.asarray(small, dtype=float)
    ink = a < (a.mean() - 40)
    if ink.mean() < 0.005:
        return 0.0
    base = Image.fromarray(ink.astype("uint8") * 255)

    def score(angle: float) -> float:
        rotated = np.asarray(base.rotate(angle, resample=Image.BILINEAR)) > 127
        h, w = rotated.shape
        rows = rotated[int(h * 0.08) : int(h * 0.92), int(w * 0.05) : int(w * 0.95)].sum(axis=1).astype(float)
        return float((rows * rows).sum())

    coarse = max(np.arange(-_SKEW_LIMIT, _SKEW_LIMIT + 0.01, 0.5), key=score)
    return float(max(np.arange(coarse - 0.5, coarse + 0.51, 0.1), key=score))


def deskew(image):
    """Turn a tilted scan level (white fill). A tilted line makes Tesseract cut words in two at the right edge."""
    angle = estimate_skew(image)
    if abs(angle) < _SKEW_MIN:
        return image
    return image.rotate(angle, resample=3, expand=False, fillcolor=255)  # 3 = bicubic


def binarize(image):
    """Pure black on white, cut at half the paper's brightness.

    Faint ink from the reverse of the leaf, the watermark digits and the shading of a camera or scanner
    lamp sit above this level; the printed text sits well below it. Tesseract's own binarisation keeps that
    haze and then drops whole code rows of match-the-list tables.
    """
    import numpy as np
    from PIL import Image

    a = np.asarray(image)
    paper = float(np.percentile(a, 50))
    level = min(max(paper * 0.5, 60.0), 140.0)
    return Image.fromarray(np.where(a < level, 0, 255).astype("uint8"))


def remove_rules(image, min_length: int = 60):
    """Erase long straight ink runs (boxes, ticks' baselines, the printed column divider) from a scan.

    Hand-drawn boxes around an option make Tesseract drop the whole line. Letters never have a straight
    horizontal or vertical stroke longer than `min_length` pixels at 300 dpi (about 5 mm), so runs at least that
    long are painted white, with a small margin for the pen's fringe.
    """
    import numpy as np
    from PIL import Image, ImageFilter

    a = np.asarray(image)
    ink = a < (a.mean() - 45)
    mask = np.zeros(ink.shape, dtype=bool)
    for transpose in (False, True):
        layer = ink.T if transpose else ink
        padded = np.zeros((layer.shape[0], layer.shape[1] + 2), dtype=np.int8)
        padded[:, 1:-1] = layer
        edges = np.diff(padded, axis=1)
        sy, sx = np.nonzero(edges == 1)
        ey, ex = np.nonzero(edges == -1)
        hits = ex - sx >= min_length
        found = np.zeros(layer.shape, dtype=bool)
        for y, x0, x1 in zip(sy[hits], sx[hits], ex[hits]):
            found[y, x0:x1] = True
        mask |= found.T if transpose else found
    if not mask.any():
        return image
    grown = Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.MaxFilter(5))
    cleaned = np.where(np.asarray(grown) > 0, 255, a).astype("uint8")
    return Image.fromarray(cleaned)
