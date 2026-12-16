import csv
import json
from pathlib import Path

import httpx
import typer

from .api_client import AffairzClient, ApiError
from .config import load_settings
from .csv_import import ANSWER_KEY_KINDS, CsvImportError, pyq_csv_to_document
from .hashing import sha256_file
from .pdf.ocr import OcrUnavailable
from .pdf.text import page_texts
from .pyq.answer_key import parse_answer_key
from .pyq.build import build_document
from .pyq.parse import parse_mains, parse_prelims
from .schema import validate_document

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # the API's express.json limit

app = typer.Typer(help="Affairz extraction, drafting and evaluation toolkit.", no_args_is_help=True, pretty_exceptions_show_locals=False)
pyq_app = typer.Typer(help="PYQ helpers.", no_args_is_help=True, pretty_exceptions_show_locals=False)
app.add_typer(pyq_app, name="pyq")


def _fail(message: str) -> "typer.Exit":
    typer.echo(message, err=True)
    return typer.Exit(1)


@app.command("import")
def import_cmd(file: Path = typer.Argument(..., exists=True, dir_okay=False)) -> None:
    """Validate an import document and upload it to the admin review queue."""
    try:
        raw = file.read_bytes()
        doc = json.loads(raw.decode("utf-8"))
    except (OSError, ValueError) as error:
        raise _fail(f"Cannot read {file}: {type(error).__name__}: {error}")
    errors = validate_document(doc)
    if errors:
        for error in errors:
            typer.echo(error, err=True)
        raise typer.Exit(1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise _fail(f"{file} is {len(raw)} bytes; the API accepts at most {MAX_UPLOAD_BYTES} bytes. Split the document.")
    try:
        result = AffairzClient(load_settings()).post_import(doc)
        batch_id, duplicates = result["batch"]["id"], result["flaggedDuplicates"]
    except ApiError as error:
        raise _fail(f"Upload failed: {error}")
    except httpx.HTTPError as error:
        raise _fail(f"Cannot reach the API: {type(error).__name__}")
    except (KeyError, TypeError):
        raise _fail("Upload failed: unexpected response shape from API")
    typer.echo(f"Batch: {batch_id}")
    typer.echo(f"Items: {len(doc['items'])}")
    typer.echo(f"Duplicates: {duplicates}")


@pyq_app.command("from-csv")
def from_csv(
    csv_file: Path = typer.Argument(..., exists=True, dir_okay=False),
    year: int = typer.Option(...),
    stage: str = typer.Option(..., help="PRELIMS or MAINS"),
    paper_code: str = typer.Option(...),
    held_on: str = typer.Option(..., help="YYYY-MM-DD"),
    answer_key_kind: str = typer.Option("NONE", help="PROVISIONAL, FINAL or NONE (required when the CSV has answers)"),
    out: Path = typer.Option(..., "-o", "--out"),
) -> None:
    """Convert a PYQ CSV to an import document."""
    kind = answer_key_kind.upper()
    if kind not in ANSWER_KEY_KINDS:
        raise _fail(f"--answer-key-kind must be one of {', '.join(ANSWER_KEY_KINDS)}")
    paper = {"year": year, "stage": stage, "paperCode": paper_code, "heldOn": held_on, "answerKeyKind": kind}
    try:
        doc = pyq_csv_to_document(csv_file, paper)
    except (CsvImportError, UnicodeDecodeError, csv.Error) as error:
        for line in getattr(error, "errors", [f"{csv_file}: {error}"]):
            typer.echo(line, err=True)
        raise typer.Exit(1)
    errors = validate_document(doc)
    if errors:
        for error in errors:
            typer.echo(error, err=True)
        raise typer.Exit(1)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    typer.echo(f"Wrote {len(doc['items'])} items to {out}")



@pyq_app.command("extract")
def extract(
    pdf: Path = typer.Argument(..., exists=True, dir_okay=False),
    year: int = typer.Option(...),
    stage: str = typer.Option(..., help="PRELIMS or MAINS"),
    paper_code: str = typer.Option(...),
    held_on: str = typer.Option(..., help="YYYY-MM-DD"),
    series: str = typer.Option(None, help="Booklet series, e.g. A"),
    answer_key: Path = typer.Option(None, "--answer-key", exists=True, dir_okay=False, help="Answer key PDF (Prelims)"),
    key_kind: str = typer.Option("NONE", "--key-kind", help="PROVISIONAL, FINAL or NONE (required with --answer-key)"),
    extractor: str = typer.Option("text", help="text (PDF text layer, OCR fallback) or ai"),
    out: Path = typer.Option(..., "-o", "--out"),
) -> None:
    """Extract PYQs from an official PDF into an import document for review."""
    stage, kind, extractor = stage.upper(), key_kind.upper(), extractor.lower()
    if stage not in ("PRELIMS", "MAINS"):
        raise _fail("--stage must be PRELIMS or MAINS")
    if kind not in ANSWER_KEY_KINDS:
        raise _fail(f"--key-kind must be one of {', '.join(ANSWER_KEY_KINDS)}")
    if extractor not in ("text", "ai"):
        raise _fail("--extractor must be text or ai")
    if extractor == "ai":
        raise _fail("The ai extractor is not available in this build; use --extractor text.")
    if answer_key and kind == "NONE":
        raise _fail("--answer-key requires --key-kind PROVISIONAL or FINAL")
    if answer_key and stage == "MAINS":
        raise _fail("Mains papers have no answer key")
    paper = {"year": year, "stage": stage, "paperCode": paper_code, "heldOn": held_on, "answerKeyKind": kind if answer_key else "NONE"}
    if series:
        paper["bookletSeries"] = series
    try:
        pages = page_texts(pdf)
        key = None
        if answer_key:
            key = parse_answer_key(page_texts(answer_key))
            paper["answerKeySha256"] = sha256_file(answer_key)
    except OcrUnavailable as error:
        raise _fail(f"OCR unavailable: {error}")
    except Exception as error:  # pypdf raises assorted errors on corrupt files
        raise _fail(f"Cannot read PDF: {type(error).__name__}: {error}")
    questions = parse_prelims(pages) if stage == "PRELIMS" else parse_mains(pages)
    if not questions:
        raise _fail(f"No questions found in {pdf}")
    doc = build_document(questions, paper, pdf, key)
    errors = validate_document(doc)
    if errors:
        for error in errors:
            typer.echo(error, err=True)
        raise typer.Exit(1)
    if key:
        unmatched = sorted(set(key) - {q.number for q in questions})
        if unmatched:
            typer.echo(f"Warning: answer key has entries for questions not extracted: {unmatched}", err=True)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    low = sum(1 for q in questions if q.confidence < 0.7)
    typer.echo(f"Wrote {len(doc['items'])} items to {out} ({low} low-confidence)")
