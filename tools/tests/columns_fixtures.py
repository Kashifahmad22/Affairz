"""Synthetic two-column bilingual fixtures. Nothing here is real exam text."""
from pathlib import Path

from fpdf import FPDF

# Looks like Hindi typed in a legacy (Kruti-Dev style) font: Latin letters, punctuation inside words, Latin-1 glyphs.
LEGACY = [
    'ladsr lkWQ;qy Ø"kZ ;kstuk ªk"Vª ukeh',
    "Lo;aHkw dkWyst izfr:Ik ;kstuk&Øe gS\\",
    "lkWQ; ;ksTkuk fo\"k; Ø\"kZ lqjf{kr çnk;d",
    "izfr:Ik vkèkkj lkexzh ;kstuk ªk\"Vª dk¸ gS",
]


def question_lines(first: int, count: int) -> list[str]:
    lines: list[str] = []
    for n in range(first, first + count):
        lines += [
            f"{n}. Synthetic question {n} about a made-up topic that wraps",
            f"   onto a second line for fixture {n}?",
            "   (a) Synthetic alpha        (b) Synthetic beta",
            "   (c) Synthetic gamma        (d) Synthetic delta",
        ]
    return lines


def two_column_pdf(path: Path, english: str = "right", pages: int = 2, per_page: int = 6, hindi_lines: list[str] | None = None) -> Path:
    """A4 bilingual fixture: English in one column, legacy-font-looking garbage in the other."""
    pdf = FPDF()
    pdf.set_auto_page_break(False)
    first = 1
    for _ in range(pages):
        pdf.add_page()
        pdf.set_font("Helvetica", size=10)
        english_x, other_x = (112, 12) if english == "right" else (12, 112)
        y = 20
        for line in question_lines(first, per_page):
            pdf.set_xy(english_x, y)
            pdf.cell(86, 6, line)
            y += 6.5
        y = 20
        for i in range(per_page * 4):
            pdf.set_xy(other_x, y)
            pdf.cell(86, 6, (hindi_lines or LEGACY)[i % len(hindi_lines or LEGACY)])
            y += 6.5
        pdf.set_xy(100, 285)
        pdf.cell(10, 5, str(pdf.page_no()))  # lone page number in the footer
        first += per_page
    pdf.output(str(path))
    return path


def scanned_two_column_pdf(path: Path, english: str = "left", pages: int = 2, per_page: int = 4, boxed_option: bool = True) -> Path:
    """Image-only bilingual page fixture: English in one column, Latin-letter garbage (standing in for Hindi) in
    the other, a printed divider, a booklet code in the header, a QR-like block, watermark digits and a
    hand-drawn box around one option. Nothing here is real exam text."""
    from PIL import Image, ImageDraw, ImageFont

    font = ImageFont.load_default(size=32)
    small = ImageFont.load_default(size=30)
    width, height = 1654, 2339  # A4 at 200 dpi
    sheets = []
    first = 1
    for _ in range(pages):
        image = Image.new("L", (width, height), 255)
        draw = ImageDraw.Draw(image)
        draw.text((1250, 60), "SYN-1-23", fill=0, font=small)
        for y in range(140, height - 120, 14):
            draw.line([(width // 2, y), (width // 2, y + 6)], fill=60, width=3)  # dotted divider
        english_x, other_x = (90, 880) if english == "left" else (880, 90)
        y = 200
        boxed_at = None
        for n in range(first, first + per_page):
            for line in (
                f"{n}. Synthetic question {n} about a made-up topic",
                "that wraps onto a second line for the fixture?",
                "(a) Synthetic alpha        (b) Synthetic beta",
                "(c) Synthetic gamma        (d) Synthetic delta",
            ):
                draw.text((english_x, y), line, fill=0, font=font)
                if line.startswith("(c)") and boxed_at is None:
                    boxed_at = y
                y += 50
            y += 50
        if boxed_option and boxed_at is not None:  # a hand-drawn box round option (d) of the first question
            draw.rectangle([english_x + 355, boxed_at - 8, english_x + 640, boxed_at + 44], outline=0, width=6)
        y = 200
        for i in range(per_page * 5):
            draw.text((other_x, y), LEGACY[i % len(LEGACY)][:36], fill=0, font=font)
            y += 50
        for qy in range(2200, 2300, 20):  # QR-like block in the margin
            for qx in range(90, 190, 20):
                if (qx + qy) % 40 == 0:
                    draw.rectangle([qx, qy, qx + 16, qy + 16], fill=0)
        draw.text((700, 1500), "24712371", fill=200, font=font)  # faint watermark digits
        sheets.append(image)
        first += per_page
    sheets[0].save(path, "PDF", resolution=200, save_all=True, append_images=sheets[1:])
    return path
