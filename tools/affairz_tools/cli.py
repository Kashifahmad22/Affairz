import json
from pathlib import Path

import typer

from .api_client import AffairzClient, ApiError
from .config import load_settings
from .csv_import import pyq_csv_to_document
from .schema import validate_document

app = typer.Typer(help="Affairz extraction, drafting and evaluation toolkit.", no_args_is_help=True)
pyq_app = typer.Typer(help="PYQ helpers.", no_args_is_help=True)
app.add_typer(pyq_app, name="pyq")


@app.command("import")
def import_cmd(file: Path = typer.Argument(..., exists=True, dir_okay=False)) -> None:
    """Validate an import document and upload it to the admin review queue."""
    doc = json.loads(file.read_text(encoding="utf-8"))
    errors = validate_document(doc)
    if errors:
        for error in errors:
            typer.echo(error, err=True)
        raise typer.Exit(1)
    try:
        result = AffairzClient(load_settings()).post_import(doc)
    except ApiError as error:
        typer.echo(f"Upload failed: {error}", err=True)
        raise typer.Exit(1)
    typer.echo(f"Batch: {result['batch']['id']}")
    typer.echo(f"Duplicates: {result['flaggedDuplicates']}")


@pyq_app.command("from-csv")
def from_csv(
    csv_file: Path = typer.Argument(..., exists=True, dir_okay=False),
    year: int = typer.Option(...),
    stage: str = typer.Option(..., help="PRELIMS or MAINS"),
    paper_code: str = typer.Option(...),
    held_on: str = typer.Option(..., help="YYYY-MM-DD"),
    out: Path = typer.Option(..., "-o", "--out"),
) -> None:
    """Convert a PYQ CSV to an import document (answer key kind NONE)."""
    paper = {"year": year, "stage": stage, "paperCode": paper_code, "heldOn": held_on, "answerKeyKind": "NONE"}
    doc = pyq_csv_to_document(csv_file, paper)
    errors = validate_document(doc)
    if errors:
        for error in errors:
            typer.echo(error, err=True)
        raise typer.Exit(1)
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    typer.echo(f"Wrote {len(doc['items'])} items to {out}")
