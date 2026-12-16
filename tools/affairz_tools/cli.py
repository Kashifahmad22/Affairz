import csv
import json
from pathlib import Path

import httpx
import typer

from .api_client import AffairzClient, ApiError
from .config import load_settings
from .csv_import import ANSWER_KEY_KINDS, CsvImportError, pyq_csv_to_document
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

